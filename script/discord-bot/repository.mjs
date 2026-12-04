import { execFile } from "node:child_process"
import { join } from "node:path"
import { promisify } from "node:util"

import { affixMechanics, inspectPresets, questionAffixes } from "./preset-evidence.mjs"
import { readWeapons, resolveWeaponPairs } from "./weapon-pairs.mjs"

const exec = promisify(execFile)
const origin = "https://github.com/greydust/where-builds-meet.git"
const branch = "refs/heads/main"
const maxFileSize = 2 * 1024 * 1024
const pathCatalog = "data/path.json"
const words = text =>
  text
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.join(" ") ?? ""

function namedPaths(question, paths) {
  const text = ` ${words(question)} `
  const contains = alias => alias && text.includes(` ${words(alias)} `)
  return paths.filter(([id, path]) => {
    if (contains(id) || contains(path.buildGroup)) return true
    // An ordinary "might" in a question is usually a verb.
    if (path.name === "Might") return /\bMight\b/.test(question) || /\bmight (?:preset|path|rotation)\b/i.test(question)
    return contains(path.name)
  })
}

async function git(args, signal) {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    SystemRoot: process.env.SystemRoot,
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  }
  try {
    const { stdout } = await exec("git", args, { env, signal, timeout: 30_000, maxBuffer: 4 * 1024 * 1024 })
    return stdout
  } catch (error) {
    if (args[2] === "grep" && error.code === 1) return ""
    throw new Error("Git repository inspection failed")
  }
}

export async function openRepository(state, signal) {
  const mirror = join(state, "repo.git")
  await git(["init", "--bare", mirror], signal)
  const prefix = ["--git-dir", mirror]
  await git([...prefix, "fetch", "--no-tags", "--depth=1", origin, `+${branch}:${branch}`], signal)
  const sha = (await git([...prefix, "rev-parse", branch], signal)).trim()
  return openSnapshot(mirror, sha, signal)
}

export async function openSnapshot(mirror, sha, signal) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Git did not return a repository commit")
  const prefix = ["--git-dir", mirror]
  const tree = await git([...prefix, "ls-tree", "-rlz", sha], signal)
  const files = new Map()
  for (const entry of tree.split("\0")) {
    const match = /^100(?:644|755) blob ([a-f0-9]{40})\s+(\d+)\t([\s\S]+)$/.exec(entry)
    if (match) files.set(match[3], { oid: match[1], size: Number(match[2]) })
  }

  async function readText(path) {
    const file = files.get(path)
    if (!file || file.size > maxFileSize) return null
    return git([...prefix, "cat-file", "blob", file.oid], signal)
  }

  async function readJson(path) {
    const value = await readText(path)
    return value === null ? null : JSON.parse(value)
  }

  function repository(catalog, weapons, paths = [], weaponChoices = []) {
    const groups = new Set(paths.map(([, path]) => path.buildGroup))
    const permitted = path => {
      const group = /^data\/(?:build|rotation)\/([^/]+)(?:\/|$)/.exec(path)?.[1]
      return !groups.size || !group || groups.has(group)
    }
    const excluded = Object.values(catalog).flatMap(({ buildGroup }) =>
      ["build", "rotation"].map(directory => `data/${directory}/${buildGroup}`).filter(path => !permitted(path)),
    )
    const names = paths.map(([id, path]) => ({ id, name: path.name }))

    async function inspect(name, args) {
      switch (name) {
        case "inspect_presets": {
          const result = await inspectPresets(
            [...files.keys()].filter(permitted),
            readJson,
            args,
            names.map(path => path.id),
            weapons,
          )
          return JSON.stringify(result)
        }
        case "list_files": {
          if (typeof args?.query !== "string") return "Provide literal text to match."
          const query = args.query.toLowerCase()
          const results = [...files.keys()]
            .filter(path => permitted(path) && path.toLowerCase().includes(query))
            .slice(0, 60)
          return results.join("\n").slice(0, 6000) || "No matching files."
        }
        case "search_repo": {
          const query = args?.query
          if (typeof query !== "string" || query.length < 3 || query.length > 120 || /[\r\n\0]/.test(query)) {
            return "Provide a one-line literal search of 3 to 120 characters."
          }
          const pathspec = []
          if (args.path_prefix != null) {
            if (typeof args.path_prefix !== "string") return "Provide a repository path, or null."
            const path = args.path_prefix.replace(/\/$/, "")
            if (
              !permitted(path) ||
              (!files.has(path) && ![...files.keys()].some(file => file.startsWith(`${path}/`)))
            ) {
              return "No tracked files at the requested path."
            }
            pathspec.push(`:(top,literal)${path}`)
          }
          const text = await git(
            [
              ...prefix,
              "grep",
              "-n",
              "-I",
              "-F",
              "-i",
              "-m",
              "2",
              "-e",
              query,
              sha,
              "--",
              ...pathspec,
              ...excluded.map(path => `:(top,exclude,literal)${path}`),
            ],
            signal,
          )
          return (
            text
              .split("\n", 24)
              .map(line => line.replace(`${sha}:`, "").slice(0, 400))
              .join("\n")
              .slice(0, 6000)
              .trimEnd() || "No matching lines."
          )
        }
        case "read_file": {
          const start = args?.start_line
          if (!Number.isSafeInteger(start) || start < 1) {
            return "Provide a tracked file under 2 MiB and a valid starting line."
          }
          const text = typeof args?.path === "string" && permitted(args.path) ? await readText(args.path) : null
          if (text === null) return "Provide a tracked file under 2 MiB and a valid starting line."
          if (text.includes("\0")) return "The selected file is binary."
          return (
            text
              .split("\n")
              .slice(start - 1, start + 79)
              .map((line, index) => `${start + index}: ${line.slice(0, 500)}`)
              .join("\n")
              .slice(0, 7000) || "No lines at the requested offset."
          )
        }
        default:
          return "Unknown repository tool."
      }
    }
    return {
      sha,
      namedPaths: names,
      weaponChoices,
      inspect,
      readRotation: path =>
        /^data\/rotation\/[^/]+\/[^/]+\.json$/.test(path) && permitted(path) ? readJson(path) : null,
    }
  }

  const [catalog, weapons, gear] = await Promise.all([
    readJson(pathCatalog),
    readWeapons(files.keys(), readJson),
    readJson("data/gear.json"),
  ])
  const paths = Object.entries(catalog ?? {}).filter(([, path]) => path.buildGroup && path.status !== "devOnly")
  return {
    ...repository(catalog ?? {}, weapons),
    forQuestion(question) {
      const explicit = new Set(namedPaths(question, paths).map(([id]) => id))
      const { matches, choices, unmatched } = resolveWeaponPairs(question, paths, weapons, explicit)
      const resolved = paths.filter(([id]) => explicit.has(id) || matches.has(id))
      const affixes = questionAffixes(question, gear?.affixes)
      return {
        ...repository(catalog ?? {}, weapons, resolved, choices),
        unmatchedWeaponPairs: unmatched,
        mentionedAffixes: affixes,
        readAffixMechanics: async () => affixMechanics(affixes, await readText("doc/damage-formula.md")),
      }
    },
  }
}
