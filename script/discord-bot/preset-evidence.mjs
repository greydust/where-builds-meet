import presetRationales from "./preset-rationales.json" with { type: "json" }

const pathsSource = "data/path.json"
const gearTiersSource = "data/breakthrough.json"
const gearSource = "data/gear.json"
const resultsSource = "tests/snapshots/rotation-dps.json"

const normalize = value => value.toLowerCase().replace(/[^a-z0-9]/g, "")

function resolveAffix(term, affixes) {
  const query = normalize(term)
  if (!query) return undefined
  const exact = affixes.find(([key, { name }]) => normalize(key) === query || normalize(name) === query)
  if (exact) return exact[0]
  const matches = affixes.filter(([key, { name }]) => normalize(key).includes(query) || normalize(name).includes(query))
  return matches.length === 1 ? matches[0][0] : undefined
}

async function listPresets(files, readJson, directory) {
  return Promise.all(
    [...files]
      .filter(path => path.startsWith(directory) && /^[^/]+\.json$/.test(path.slice(directory.length)))
      .map(async path => ({ path, id: path.slice(directory.length, -5), data: await readJson(path) })),
  )
}

function buildAffixes(build, tier, keys) {
  return Object.fromEntries(
    Object.entries(build.gearByTier ?? {})
      .filter(([level]) => tier === null || Number(level) === tier)
      .map(([level, equipment]) => {
        const base = Object.entries(equipment).filter(([, item]) => keys.includes(item?.baseAffix?.key))
        const slots = Object.entries(equipment).flatMap(([slot, item]) => {
          const matches = (item?.additionalAffixes ?? []).filter(affix => keys.includes(affix.key))
          return matches.length ? [[slot, matches.map(({ key, value }) => ({ key, value }))]] : []
        })
        const equipped = slots.flatMap(([, affixes]) => affixes)
        const counts = Object.fromEntries(keys.map(key => [key, equipped.filter(affix => affix.key === key).length]))
        const baseCounts = Object.fromEntries(
          keys.map(key => [key, base.filter(([, item]) => item.baseAffix.key === key).length]),
        )
        return [
          level,
          {
            total_counts: Object.fromEntries(keys.map(key => [key, counts[key] + baseCounts[key]])),
            counts,
            by_slot: Object.fromEntries(slots),
            base_counts: baseCounts,
            base_by_slot: Object.fromEntries(base.map(([slot, { baseAffix }]) => [slot, baseAffix])),
          },
        ]
      }),
  )
}

function comparableBenchmarks(snapshot, gearTiers, pathId, rotations, builds, tier, soloLevel) {
  if (snapshot?.schemaVersion !== 2) return []
  const rotationNames = new Map(rotations.map(({ id, data }) => [id, data.name]))
  const buildNames = new Map(builds.map(({ id, data }) => [id, data.name]))
  const benchmarks = new Map()
  for (const [id, record] of Object.entries(snapshot.cases ?? {})) {
    const [casePath, rotation, build] = id.split("/")
    if (casePath !== pathId || !rotationNames.has(rotation) || !buildNames.has(build)) continue
    const { fixture } = record
    if (fixture?.rotation !== rotation || fixture.build !== build || !Number.isFinite(record.dps)) continue
    if (soloLevel !== null && fixture.breakthrough !== String(soloLevel)) continue
    const gearTier = gearTiers?.[fixture.breakthrough]?.gearTier ?? null
    if (tier !== null && gearTier !== tier) continue
    const conditions = Object.fromEntries(
      Object.entries(fixture).filter(([key]) => key !== "build" && key !== "rotation"),
    )
    const key = JSON.stringify([rotation, record.duration, conditions])
    if (!benchmarks.has(key)) {
      benchmarks.set(key, {
        rotation: rotationNames.get(rotation),
        rotation_id: rotation,
        gear_tier: gearTier,
        solo_level: Number(fixture.breakthrough),
        duration: record.duration,
        conditions,
        results: [],
      })
    }
    benchmarks.get(key).results.push({ build: buildNames.get(build), build_id: build, dps: record.dps })
  }
  return [...benchmarks.values()].slice(0, 20)
}

export async function inspectPresets(files, readJson, args, namedPathIds = []) {
  const {
    path,
    rotation,
    gear_tier: tier,
    solo_level: soloLevel,
    affix_keys: affixKeys,
    affix_count_clue: clue = null,
    explain_affixes: explanation = null,
  } = args ?? {}
  if (
    typeof path !== "string" ||
    (rotation !== null && typeof rotation !== "string") ||
    (tier !== null && (!Number.isSafeInteger(tier) || tier < 1)) ||
    (soloLevel !== null && (!Number.isSafeInteger(soloLevel) || soloLevel < 1)) ||
    !Array.isArray(affixKeys) ||
    affixKeys.length > 5 ||
    affixKeys.some(key => typeof key !== "string" || key.length > 64) ||
    (clue !== null &&
      (typeof clue?.affix !== "string" ||
        clue.affix.length > 64 ||
        !Number.isSafeInteger(clue.count) ||
        clue.count < 0)) ||
    (explanation !== null &&
      ((explanation.build !== null && typeof explanation.build !== "string") ||
        !Array.isArray(explanation.affixes) ||
        explanation.affixes.length > 5 ||
        explanation.affixes.some(affix => typeof affix !== "string" || affix.length > 64)))
  ) {
    return {
      error: "Provide a path name, optional exact rotation, gear tier and Solo Level, and up to five affix keys.",
    }
  }
  const paths = await readJson(pathsSource)
  const pathOptions = Object.entries(paths ?? {}).filter(([id]) => !namedPathIds.length || namedPathIds.includes(id))
  const matches =
    namedPathIds.length === 1
      ? pathOptions
      : pathOptions.filter(
          ([id, data]) =>
            data.buildGroup &&
            [id, data.name, data.buildGroup].some(
              name => typeof name === "string" && normalize(name) === normalize(path),
            ),
        )
  if (matches.length !== 1) {
    return { error: "Select an exact path.", paths: pathOptions.map(([id, data]) => ({ id, name: data.name })) }
  }
  const [[pathId, definition]] = matches
  const [buildFiles, rotationFiles, snapshot, gearTiers, gear] = await Promise.all([
    listPresets(files, readJson, `data/build/${definition.buildGroup}/`),
    listPresets(files, readJson, `data/rotation/${definition.buildGroup}/`),
    readJson(resultsSource),
    readJson(gearTiersSource),
    readJson(gearSource),
  ])
  const affixes = Object.entries(gear?.affixes ?? {})
  const terms = clue === null ? affixKeys : [...affixKeys, clue.affix]
  const requestedAffixes = terms.map(term => resolveAffix(term, affixes))
  const unresolved = terms.filter((_, index) => !requestedAffixes[index])
  if (unresolved.length) {
    return {
      error: "Unrecognized or ambiguous affix. Retry with an exact affix key or name.",
      unresolved,
      affixes: Object.fromEntries(affixes.map(([key, { name }]) => [key, name])),
    }
  }
  const keys = [...new Set(requestedAffixes)]
  const builds = buildFiles
    .filter(entry => typeof entry.data?.name === "string" && typeof entry.data.id === "string")
    .map(({ path, data }) => ({ path, id: data.id, data }))
  const rotations = rotationFiles.filter(entry => typeof entry.data?.name === "string")
  const selected =
    rotation === null
      ? rotations
      : rotations.filter(({ id, data }) => [id, data.name].some(name => normalize(name) === normalize(rotation)))
  const selectedTier = soloLevel === null ? tier : gearTiers?.[soloLevel]?.gearTier
  const rotationOptions = rotations.map(({ path: source, id, data }) => ({ source, id, name: data.name }))
  if (!selected.length && rotation !== null) return { error: "Select an exact rotation.", rotations: rotationOptions }
  if (selectedTier === undefined || (tier !== null && tier !== selectedTier)) {
    return { error: "Gear tier and Solo Level are different. Set only the field the question specifies." }
  }
  const benchmarks = comparableBenchmarks(snapshot, gearTiers, pathId, selected, builds, selectedTier, soloLevel)
  const reviewedRationales = presetRationales.filter(
    rationale =>
      rationale.path_id === pathId &&
      benchmarks.some(
        benchmark =>
          benchmark.rotation_id === rationale.rotation_id &&
          benchmark.gear_tier === rationale.gear_tier &&
          benchmark.solo_level === rationale.solo_level &&
          benchmark.results.some(
            result => result.build_id === rationale.build_id && result.dps === rationale.baseline_dps,
          ),
      ),
  )
  const buildEvidence = builds.map(({ path: source, id, data }) => ({
    source,
    id,
    name: data.name,
    fully_relayed: data.relayed === true,
    affixes_by_gear_tier: buildAffixes(data, selectedTier, keys),
    reviewed_rationales: reviewedRationales.filter(rationale => rationale.build_id === id),
  }))
  const clueKey = clue === null ? null : requestedAffixes.at(-1)
  const matchesByCount =
    clue === null
      ? []
      : buildEvidence.filter(build =>
          Object.values(build.affixes_by_gear_tier).some(({ total_counts }) => total_counts[clueKey] === clue.count),
        )
  const resolvedBuild = matchesByCount.length === 1 ? matchesByCount[0] : null
  const matchingTiers = Object.entries(resolvedBuild?.affixes_by_gear_tier ?? {}).filter(
    ([, { total_counts }]) => total_counts[clueKey] === clue?.count,
  )
  const matchingTierNumbers = new Set(matchingTiers.map(([level]) => Number(level)))
  const explainedAffixes = [...new Set((explanation?.affixes ?? []).map(term => resolveAffix(term, affixes)))]
  const pathNames = [pathId, definition.name, definition.buildGroup]
    .filter(name => typeof name === "string")
    .map(normalize)
  const explanationName = normalize(explanation?.build ?? "")
  const reviewedMatches = explainedAffixes.length
    ? buildEvidence.flatMap(build => {
        const names = [build.id, build.name].map(normalize)
        const matchesName =
          !explanationName ||
          pathNames.includes(explanationName) ||
          names.some(
            name =>
              explanationName === name ||
              pathNames.some(pathName => [pathName + name, pathName + "s" + name].includes(explanationName)),
          )
        if (!matchesName) return []
        return build.reviewed_rationales
          .filter(
            rationale =>
              (clue === null ||
                build.affixes_by_gear_tier[rationale.gear_tier]?.total_counts[clueKey] === clue.count) &&
              explainedAffixes.every(key => key && Object.hasOwn(rationale.reasons, key)),
          )
          .map(review => ({ build, review }))
      })
    : []
  const { build: explainedBuild, review } = reviewedMatches.length === 1 ? reviewedMatches[0] : {}
  const rotationName = selected.find(rotation => rotation.id === review?.rotation_id)?.data.name
  return {
    path_id: pathId,
    path_name: definition.name,
    default_build_id: definition.defaultBuild ?? null,
    default_rotation_id: definition.defaultRotation ?? null,
    affix_names: Object.fromEntries(keys.map(key => [key, gear.affixes[key].name])),
    builds: resolvedBuild
      ? [
          {
            ...resolvedBuild,
            affixes_by_gear_tier: Object.fromEntries(matchingTiers),
            reviewed_rationales: resolvedBuild.reviewed_rationales.filter(rationale =>
              matchingTierNumbers.has(rationale.gear_tier),
            ),
          },
        ]
      : buildEvidence,
    affix_count_matches: clue === null ? null : matchesByCount.map(({ id, name }) => ({ id, name })),
    rotations: rotationOptions,
    benchmark_source: resultsSource,
    benchmarks: resolvedBuild
      ? benchmarks.flatMap(benchmark => {
          const results = benchmark.results.filter(result => result.build_id === resolvedBuild.id)
          return results.length && matchingTierNumbers.has(benchmark.gear_tier)
            ? [Object.assign({}, benchmark, { results })]
            : []
        })
      : benchmarks,
    rationale_source: "script/discord-bot/preset-rationales.json",
    reviewed_reply:
      review && rotationName
        ? [
            `**${explainedBuild.name}** · ${rotationName}, Solo Level ${review.solo_level} (gear tier ${review.gear_tier})`,
            ...explainedAffixes.map(key => review.reasons[key]),
            "Source: `script/discord-bot/preset-rationales.json`",
          ].join("\n\n")
        : null,
  }
}
