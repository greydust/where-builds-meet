import comboData from "@gamedata/skill-combo.json"

import type { SkillRecord } from "./rotationTimeline"

type ComboGroup = {
  skills: string[]
  consecutive?: boolean
  preserveThrough?: Record<string, number>
  cooldown?: number
}

type ComboGrant = {
  group: string
  consecutive?: boolean
  skills?: string[]
  from: number | "end" | "hit" | "miss"
  opens?: number
  until?: number
  duration?: number
  requirement?: unknown
  hit?: boolean
  priorGroup?: string
  uses?: number
  cooldown?: number
  resetsCooldown?: boolean
}

type ComboWindow = {
  skills: string[]
  opensAt: number
  expiresAt: number
  sourceEnd: () => number
  uses: number
  consecutive?: boolean
}

const groups: Record<string, ComboGroup> = comboData.groups
const upgradesOnBuff = new Map(Object.entries(comboData.upgradesOnBuff))
const grants = comboData.grants as Record<string, ComboGrant[]>
const requirements: Record<string, unknown> = comboData.requirements
const groupBySkill = new Map(Object.entries(groups).flatMap(([id, group]) => group.skills.map(skill => [skill, id])))
const blockRepeatAfter = new Map<string, string[]>(Object.entries(comboData.blockRepeatAfter))
const gatedSkills = new Set([...groupBySkill.keys(), ...Object.keys(requirements), ...blockRepeatAfter.keys()])

const collisionSources = new Set(Object.keys(grants).filter(id => grants[id].some(rule => rule.from === "hit")))

export function grantsOnHit(id: string) {
  return collisionSources.has(id)
}

export function hasComboRule(skill: string) {
  return gatedSkills.has(skill) || Object.hasOwn(grants, skill)
}

export function createRotationCombos(skills: Record<string, SkillRecord>) {
  const candidates = [...gatedSkills].filter(id => skills[id] && !skills[id].hideFromRotationEditor)
  let blockedRepeat: string | undefined
  let windows = new Map<string, ComboWindow>()
  let blockedUntil = new Map<string, number>()
  let nextGrant = new Map<ComboGrant, number>()
  const isOpen = (window: ComboWindow, time: number) =>
    window.opensAt <= time + 1e-9 && window.opensAt <= window.sourceEnd() + 1e-9 && time < window.expiresAt - 1e-9

  const available = (id: string, time: number, passes: (requirement: unknown) => boolean) => {
    if (id === blockedRepeat) return false
    const group = groupBySkill.get(id)
    if (group) {
      const window = windows.get(group)
      if (time < (blockedUntil.get(group) ?? 0) - 1e-9 || !window?.skills.includes(id) || !isOpen(window, time))
        return false
    }
    return passes(requirements[id])
  }

  return {
    available,
    save: () => ({ windows, blockedUntil, nextGrant, blockedRepeat }),
    load: (state: {
      windows: typeof windows
      blockedUntil: typeof blockedUntil
      nextGrant: typeof nextGrant
      blockedRepeat: string | undefined
    }) => {
      ;({ windows, blockedUntil, nextGrant, blockedRepeat } = state)
    },
    applyBuff(id: string, time: number) {
      const upgrade = upgradesOnBuff.get(id)
      if (!upgrade) return
      const window = windows.get(groupBySkill.get(upgrade.from)!)
      if (window && isOpen(window, time) && window.skills.includes(upgrade.from)) {
        window.skills = [upgrade.to]
        window.expiresAt = time + upgrade.duration
      }
    },
    unavailable(time: number, passes: (requirement: unknown) => boolean) {
      return candidates.filter(id => !available(id, time, passes))
    },
    finish(id: string, components: Record<number, string> | undefined) {
      const partial = blockRepeatAfter.get(id)
      if (!partial || !components) return
      const last = Object.values(components).at(-1)
      if (last && partial.includes(last)) blockedRepeat = id
    },
    use(id: string, time: number, ordered: boolean) {
      const consumedGroup = groupBySkill.get(id)
      if (consumedGroup) {
        const window = windows.get(consumedGroup)
        if (window && --window.uses === 0) windows.delete(consumedGroup)
        const cooldown = groups[consumedGroup].cooldown
        if (cooldown) blockedUntil.set(consumedGroup, time + cooldown)
      }
      if (!ordered) return
      blockedRepeat = undefined
      for (const [groupId, window] of windows) {
        const group = groups[groupId]
        if (!window.consecutive) continue
        const duration = group.preserveThrough?.[id]
        if (duration !== undefined && isOpen(window, time)) window.expiresAt = window.sourceEnd() + duration
        else windows.delete(groupId)
      }
    },
    grant(
      id: string,
      time: number,
      sourceEnd: () => number,
      adjust: (offset: number) => number,
      passes: (requirement: unknown) => boolean,
      missed: boolean,
      phase: "start" | "end" | "hit" | "miss" = "start",
    ) {
      const requirement = skills[id]?.comboGrantRequirement
      if (requirement && !passes(requirement)) return
      for (const rule of grants[id] ?? []) {
        const trigger = typeof rule.from === "number" ? "start" : rule.from
        if (trigger !== phase || (rule.hit && missed) || !passes(rule.requirement)) continue
        if (time < (nextGrant.get(rule) ?? 0) - 1e-9) continue
        if (rule.priorGroup) {
          const prior = windows.get(rule.priorGroup)
          if (!prior || !isOpen(prior, time)) continue
          windows.delete(rule.priorGroup)
        }
        const from = typeof rule.from === "number" ? rule.from : 0
        const grantAt = time + adjust(from)
        const opensAt = time + adjust(rule.opens ?? from)
        if (opensAt > sourceEnd() + 1e-9) continue
        const expiresAt = rule.until === undefined ? grantAt + (rule.duration ?? Infinity) : time + adjust(rule.until)
        if (rule.cooldown) nextGrant.set(rule, grantAt + rule.cooldown)
        if (rule.resetsCooldown) blockedUntil.delete(rule.group)
        windows.set(rule.group, {
          consecutive: rule.consecutive ?? groups[rule.group].consecutive,
          skills: rule.skills ?? groups[rule.group].skills,
          opensAt,
          expiresAt,
          sourceEnd,
          uses: rule.uses ?? 1,
        })
      }
    },
  }
}
