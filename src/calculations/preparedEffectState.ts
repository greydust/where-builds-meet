import {
  compileNumericRequirement,
  type EditableObject,
  type RequirementState,
  type ResourceState,
} from "./rotationTimeline"
import { trackedEffectMetadata, type EffectState } from "./trackedEffectState"

function collectNumericRequirements(requirements: unknown[]) {
  const numericRequirements: Array<NonNullable<ReturnType<typeof compileNumericRequirement>>> = []
  const numericKeys = new Set<string>()
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (!value || typeof value !== "object") return
    const condition = value as EditableObject
    const predicate = compileNumericRequirement(condition)
    if (predicate) {
      const key = JSON.stringify(condition)
      if (!numericKeys.has(key)) {
        numericKeys.add(key)
        numericRequirements.push(predicate)
      }
    }
    Object.values(condition).forEach(visit)
  }
  requirements.forEach(visit)
  return numericRequirements
}

/** Run-local preparation. Numerical predicates are keyed by their result, so HP changes
 * that stay on the same side of a threshold do not rebuild contributions. */
export function createPreparedEffectState(requirements: unknown[]) {
  type Tests = ReturnType<typeof collectNumericRequirements>
  // Include every definition. The first hit in a cache bucket determines
  // effect order when an equivalent stack set is reinserted in another order.
  const numericRequirements = collectNumericRequirements(requirements)
  const states = new Map<string, EditableObject[]>()
  const identities = new Map<object, number>()
  let nextIdentity = 0
  const modifierKeys = new WeakMap<object, { key: string; requirements: Tests }>()
  const identity = (value: object) => {
    let id = identities.get(value)
    if (id === undefined) {
      id = nextIdentity++
      identities.set(value, id)
    }
    return id
  }
  const get = (
    buffs: EffectState,
    debuffs: EffectState,
    resources: ResourceState = {},
    state: RequirementState = {},
    staticEffects: object,
    modifiers: object,
    resolve: () => EditableObject[],
  ) => {
    let modifierKey = modifierKeys.get(modifiers)
    if (modifierKey === undefined) {
      modifierKey = { key: JSON.stringify(modifiers), requirements: collectNumericRequirements([modifiers]) }
      modifierKeys.set(modifiers, modifierKey)
    }
    let predicates = ""
    const appendPredicate = (test: Tests[number]) => {
      predicates += test(state, resources) ? "1" : "0"
    }
    numericRequirements.forEach(appendPredicate)

    modifierKey.requirements.forEach(appendPredicate)
    // The three large fragments are already serialized JSON. Concatenate complete
    // values instead of escaping their contents again for each hit.
    const key = [
      identity(staticEffects),
      modifierKey.key,
      trackedEffectMetadata(buffs).requirementKey,
      trackedEffectMetadata(debuffs).requirementKey,
      JSON.stringify([state?.currentMartialArt, state?.currentWeapon]),
      predicates,
    ].join(",")
    let effects = states.get(key)
    if (!effects) {
      effects = resolve()
      states.set(key, effects)
    }
    return effects
  }
  const save = () => [new Map(states), new Map(identities), nextIdentity] as const
  return Object.assign(get, {
    save,
    load: ([s, i, n]: ReturnType<typeof save>) => {
      for (const [k, v] of s) states.set(k, v)
      for (const [k, v] of i) identities.set(k, v)
      nextIdentity = n
    },
  })
}
