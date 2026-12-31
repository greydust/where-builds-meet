import cnWalking from "@gamedata/cn/skill-walking.json"
import walking from "@gamedata/skill-walking.json"
import system from "@gamedata/system.json"

import { isCN } from "@/application/server"
import type { WeaponFamily } from "@/types"

import type { EditableObject, SkillRecord, TrackedEffect } from "./rotationTimeline"

const weaponSpeeds: Partial<Record<WeaponFamily, number>> = system.combatMoveSpeed.byWeapon

export function combatMoveSpeed(weapon?: WeaponFamily) {
  return (weapon && weaponSpeeds[weapon]) ?? system.combatMoveSpeed.default
}

type WalkEvidence = {
  translation: string
  lockedTranslation?: string
  observedTranslation?: string
  window?: number[]
  steadyState?: { unitsPerSecond: number }
}
const actionEvidence: Record<number, { phases: Record<string, WalkEvidence> }> = isCN
  ? cnWalking.skills
  : walking.skills

/** A component inherits the parent's action only if it represents a phase of it. */
export function skillWalkWindow(
  skill: SkillRecord | undefined,
  parent: SkillRecord | undefined,
  duration: number,
  adjust: (time: number) => number,
) {
  if (!skill || (skill.movement && !skill.movement.phases?.some(phase => "walkFrom" in phase))) return
  const source =
    skill.interruptPriority?.sourceSkillId ?? (skill.sourcePhase && parent?.interruptPriority?.sourceSkillId)
  if (source === undefined) return
  const phase = actionEvidence[source]?.phases[skill.sourcePhase ?? "cast"]
  if (!phase || phase.lockedTranslation === "denied" || phase.translation === "denied") return
  if ((phase.observedTranslation ?? phase.translation) !== "allowed") return
  const walk = skill.movement?.phases?.find(part => "walkFrom" in part)
  const from = adjust(Math.max(phase.window?.[0] ?? 0, walk?.walkFrom ?? 0))
  const until = phase.window ? Math.min(duration, adjust(phase.window[1])) : duration
  if (from >= until) return
  const speed = phase.steadyState?.unitsPerSecond ?? combatMoveSpeed(skill.weapon ?? parent?.weapon)
  return { from, until, speed }
}

/** Path samples are [local seconds, forward travel]. A negative remaining distance means the target is behind us. */
type MovementPhase = {
  path: number[][] | string
  stopAt?: number
  preserveRecoil?: boolean
  selectAt?: number
  lateral?: number
  bands?: Array<
    ({ upTo: number } | { below: number }) & {
      path?: number[][]
      to?: number
      travel?: number
      window?: number[]
      hitbox?: number[][]
      correctUntil?: number
      side?: number
    }
  >
}
type Teleport =
  | { at: number; offsetFromStart: number }
  | { at: number; effect: string; selectAt: number; defaultDistance: number }
export type SkillMovement = MovementPhase & {
  phases?: (MovementPhase | Teleport | { walkFrom: number })[]
  window?: number[]
  lateContact?: { window: number[]; hitbox: number[] }
  hitboxAt?: number
  onContact?: number[][]
  onHitPath?: number[][]
}

export type Movement = {
  times: number[]
  distances: number[]
  hitboxDistance?: number
  contact?: { marker: number; time: number }
  next?: Movement
}

export function distanceAt(move: Movement, time: number): number {
  if (move.next && time >= move.next.times[0]) return distanceAt(move.next, time)
  return phaseDistance(move, time)
}

function phaseDistance(move: Movement, time: number) {
  const { times, distances } = move
  if (time <= times[0]) return distances[0]
  if (time >= times[times.length - 1]) return distances[distances.length - 1]
  for (let i = 1; i < times.length; i++) {
    if (time > times[i]) continue
    const fraction = (time - times[i - 1]) / (times[i] - times[i - 1])
    return distances[i - 1] + fraction * (distances[i] - distances[i - 1])
  }
  return distances[distances.length - 1]
}

/** Signed positions admitted by a center selection or a physical overlap. */
export function contactBounds(action: EditableObject, targetRadius: number): [number, number] {
  const hitbox = action.hitbox as number[]
  const radius = action.targetCenterOnly ? 0 : targetRadius
  return [hitbox[0] - radius, hitbox[1] + radius]
}

// The number of separate intervals can change between animation samples.
function sampledContact(move: Movement, samples: number[][], radius: number) {
  for (const sample of samples) {
    const distance = distanceAt(move, sample[0])
    for (let i = 1; i < sample.length; i += 2)
      if (distance >= sample[i] - radius && distance <= sample[i + 1] + radius) return sample[0]
  }
}

/** Intersect each linear section of actor and weapon travel. Never sweep across a teleport or turn. */
function firstContact(move: Movement, samples: number[][], radius = 0) {
  for (let i = 1; i < samples.length; i++) {
    const [from, low, high] = samples[i - 1]
    const [until, endLow, endHigh] = samples[i]
    let time = from
    while (time <= until) {
      while (move.next && move.next.times[0] <= time) move = move.next
      const phaseEnd = move.next?.times[0] ?? Infinity
      const next = Math.min(until, phaseEnd, move.times.find(t => t > time) ?? Infinity)
      const fraction = (time - from) / (until - from)
      const distance = phaseDistance(move, time)
      const ahead = distance - radius - high - fraction * (endHigh - high)
      const behind = low + fraction * (endLow - low) - distance - radius
      if (ahead < 0 && behind < 0) return time
      if (next === time) break
      const end = phaseDistance(move, next)
      const delta = ((next - time) / (until - from)) * (ahead >= 0 ? endHigh - high : endLow - low)
      const closing = ahead >= 0 ? distance - end + delta : end - distance - delta
      const gap = Math.max(ahead, behind)
      if (closing > gap) return time + (gap / closing) * (next - time)
      if (next === until && next !== phaseEnd) break
      time = next
    }
  }
}

export function stationaryContact(action: EditableObject, distance: number, targetRadius: number) {
  const move = { times: [0], distances: [distance] }
  const contact = action.sampledIntervals ? sampledContact : firstContact
  return contact(move, action.hitbox as number[][], action.targetCenterOnly ? 0 : targetRadius) !== undefined
}

function fixedContact(move: Movement, window: number[], action: EditableObject, radius: number) {
  const bounds = contactBounds(action, radius)
  return firstContact(
    move,
    window.map(time => [time, ...bounds]),
  )
}

type Projectile = { radius: number; ticksPerSecond: number; aimLimit?: number; swept?: boolean; path: number[][] }

export type AcceleratedFlight = {
  speed: number
  acceleration: number
  maxSpeed: number
  duration: number
  detonateOnExpiry?: boolean
}

/** Straight flight to the near edge of a stationary target. Speed updates before displacement. */
export function flightSeconds(shot: AcceleratedFlight, distance: number) {
  let speed = shot.speed
  let traveled = 0
  for (let tick = 0; tick <= shot.duration * 60; tick++) {
    if (traveled >= distance) return tick / 60
    speed = Math.min(shot.maxSpeed, speed + shot.acceleration / 60)
    traveled += speed / 60
  }
  return shot.detonateOnExpiry ? shot.duration : undefined
}

/** Launch-relative pose keys at zero and maximum aim. Motion correction is linear in the aim point. */
function projectileContact(shot: Projectile, weight: number, launch: number, targetRadius: number) {
  const radius2 = (shot.radius + targetRadius) ** 2
  let previousX = 0
  let previousZ = 0
  const first = shot.path[0][0]
  for (let i = 1; i < shot.path.length; i++) {
    const a = shot.path[i - 1]
    const b = shot.path[i]
    for (let tick = a[0] + (i === 1 ? 0 : 1); tick <= b[0]; tick++) {
      const fraction = (tick - a[0]) / (b[0] - a[0])
      const at = (axis: number) => a[axis] + (b[axis] - a[axis]) * fraction
      const x = weight ? at(1) * (1 - weight) + at(4) * weight : at(1)
      const z = (weight ? at(3) * (1 - weight) + at(5) * weight : at(3)) - launch
      const y = at(2)
      const vertical = Math.max(0, -y, y - 2.4)
      let gap2 = x * x + z * z
      // The degenerate cylinder is swept between consecutive centers at constant height.
      if (shot.swept && tick > first) {
        const dx = previousX - x
        const dz = previousZ - z
        const length2 = dx * dx + dz * dz
        const t = length2 && Math.min(1, Math.max(0, -(x * dx + z * dz) / length2))
        gap2 = (x + dx * t) ** 2 + (z + dz * t) ** 2
      }
      if (gap2 + vertical * vertical < radius2) return tick / shot.ticksPerSecond
      previousX = x
      previousZ = z
    }
  }
}

function phasePath(phase: MovementPhase, skills: Record<string, SkillRecord>) {
  const path = typeof phase.path === "string" ? skills[phase.path]?.movement?.path : phase.path
  return Array.isArray(path) && path.length ? path : undefined
}

/** A tracked crossing rotates and scales the planar dash, then resumes raw motion past its destination. */
function crossingPath(
  path: number[][],
  distance: number,
  selected: number,
  lateral: number,
  end: number,
  to: number,
  side: number,
) {
  const [, length, width] = path.find(([time]) => time === end)!
  const range = Math.hypot(selected, lateral)
  const targetZ = (to * selected - side * lateral) / range
  const targetX = (to * lateral + side * selected) / range
  const originX = path[0][2]
  const deltaZ = distance - targetZ
  const deltaX = targetX - originX
  const norm = length * length + (width - originX) ** 2
  const scale = (deltaZ * length + deltaX * (width - originX)) / norm
  const turn = (deltaX * length - deltaZ * (width - originX)) / norm
  return path.map(([time, forward, offset]) => {
    const z = time > end ? targetZ - (forward - length) : distance - forward * scale + (offset - originX) * turn
    const x = time > end ? targetX + offset - width : originX + forward * turn + (offset - originX) * scale
    return Math.sign(z) * Math.hypot(z, x)
  })
}

function buildPhase(phase: MovementPhase, path: number[][], distance: number, selected = distance) {
  const range = phase.lateral ? Math.hypot(selected, phase.lateral) : selected
  const band = phase.bands?.find(item => ("below" in item ? range < item.below : range <= item.upTo))
  path = band?.path ?? path
  const travel = band?.to === undefined ? band?.travel : distance - band.to
  const end = band?.correctUntil ?? path[path.length - 1][0]
  if (phase.lateral && band?.side !== undefined && band.to !== undefined) {
    const move: Movement = {
      times: path.map(point => point[0]),
      distances: crossingPath(path, distance, selected, phase.lateral, end, band.to, band.side),
    }
    return { move, band }
  }
  const extent = band?.correctUntil === undefined ? path[path.length - 1][1] : path.find(([time]) => time === end)![1]
  const scale = travel === undefined ? 1 : travel / extent
  const limit = phase.stopAt === undefined ? -Infinity : Math.min(distance, phase.stopAt)
  let blocked = 0
  let x = 0
  let z = distance
  let lastSide = 0
  let lastForward = 0
  const move: Movement = {
    times: path.map(point => point[0]),
    distances: path.map(([time, raw]) => {
      // Scale only the controller segment. Its authored recovery is relative to the destination.
      const displacement = time > end ? (travel ?? extent) + raw - extent : raw * scale
      if (band?.side !== undefined) {
        const side = band.side * (time > end ? 1 : raw / extent)
        const dx = side - lastSide
        const dz = lastForward - displacement
        lastSide = side
        lastForward = displacement
        // Stop at the first circle intersection and slide the remaining delta along the tangent.
        const dot = x * dx + z * dz
        const length2 = dx * dx + dz * dz
        const determinant = dot * dot - length2 * (x * x + z * z - limit * limit)
        x += dx
        z += dz
        if (limit > 0 && dot < 0 && determinant >= 0) {
          const rest = 1 - Math.max(0, (-dot - Math.sqrt(determinant)) / length2)
          if (rest > 0) {
            const cx = x - rest * dx
            const cz = z - rest * dz
            const normal = (cx * dx + cz * dz) / (cx * cx + cz * cz)
            x -= rest * normal * cx
            z -= rest * normal * cz
          }
        }
        return Math.hypot(x, z)
      }
      const position = distance - displacement + blocked
      if (phase.preserveRecoil && position < limit) blocked += limit - position
      return Math.max(limit, position)
    }),
  }
  if (band?.to !== undefined && !band.correctUntil && !phase.preserveRecoil && !band.side)
    move.distances[path.length - 1] = Math.max(limit, band.to)
  return { move, band }
}

/** Resolve a single cast component without mutating the skill catalog or changing action slots. */
export function planSkillMovement(
  definition: SkillMovement,
  skills: Record<string, SkillRecord>,
  distance: number,
  targetRadius: number,
  actions: EditableObject[],
  duration: number,
  startTime: number,
  adjust: (time: number) => number,
  tolerance: number,
  buffs?: ReadonlyMap<string, TrackedEffect>,
  walk?: { from: number; until: number; speed: number; goal: number },
  evaluateDistance = true,
) {
  const path = phasePath(definition, skills)
  if (!path) return
  const { move, band } = buildPhase(definition, path, distance)
  let current = move
  for (const phase of definition.phases ?? []) {
    if ("walkFrom" in phase) {
      if (!walk || walk.from >= walk.until) continue
      const from = Math.abs(distanceAt(current, walk.from))
      const seconds = Math.min(walk.until - walk.from, Math.abs(walk.goal - from) / walk.speed)
      if (seconds <= 0) continue
      const end = from + Math.sign(walk.goal - from) * seconds * walk.speed
      current.next = { times: [walk.from, walk.from + seconds], distances: [from, end] }
      current = current.next
      continue
    }
    if ("at" in phase) {
      if (phase.at > duration) break
      let destination: number
      if ("effect" in phase) {
        const marker = buffs?.get(phase.effect)
        if (!marker || (marker.expiresAt ?? Infinity) <= startTime + adjust(phase.selectAt)) continue
        destination = marker.distance ?? phase.defaultDistance
      } else destination = Math.abs(distance - phase.offsetFromStart)
      current.next = { times: [phase.at], distances: [destination] }
      current = current.next
      continue
    }
    const samples = phasePath(phase, skills)
    if (!samples || samples[0][0] >= duration) break
    // Face the target again before selecting the next dash, even after passing it.
    const separation = Math.abs(distanceAt(current, samples[0][0]))
    const selection = phase.selectAt === undefined ? separation : Math.abs(distanceAt(current, phase.selectAt))
    current.next = buildPhase(phase, samples, separation, selection).move
    current = current.next
  }
  const launch = definition.hitboxAt
  if (launch !== undefined) move.hitboxDistance = distanceAt(move, launch)
  if (launch !== undefined && move.hitboxDistance !== undefined && actions.some(action => action.projectile)) {
    let first = Infinity
    for (const action of actions) {
      if (!action.projectile) continue
      const shot = action.projectile as Projectile
      const limit = shot.aimLimit
      const aim = limit && distance >= limit ? limit + move.hitboxDistance - distance : move.hitboxDistance
      const weight = limit ? aim / limit : 0
      const fired = launch <= duration + tolerance
      // Keep the resolved aim even on a miss. A follow-up cast can move the player during flight.
      if (fired && limit) action.projectileAimWeight = weight
      const flight = fired ? projectileContact(shot, weight, move.hitboxDistance, targetRadius) : undefined
      if (flight === undefined) {
        if (!fired || evaluateDistance) action.type = "inactive"
        else first = Math.min(first, Number(action.time))
      } else {
        action.time = launch + flight
        first = Math.min(first, launch + flight)
      }
    }
    for (const action of actions) {
      if (!action.afterCast || !action.requiresHit || action.hitbox) continue
      if (Number.isFinite(first)) action.time = first
      else action.type = "inactive"
    }
  }
  const window = band?.window ?? definition.window
  const opening = actions.find(action => action.sweep && Array.isArray(action.hitbox))
  if (opening && Array.isArray(opening.hitbox)) {
    const animated = Array.isArray(opening.hitbox[0])
    if (window || animated) {
      const animatedContact = opening.sampledIntervals ? sampledContact : firstContact
      let contact = animated
        ? animatedContact(move, band?.hitbox ?? opening.hitbox, opening.targetCenterOnly ? 0 : targetRadius)
        : fixedContact(move, window!, opening, targetRadius)
      const late = definition.lateContact
      if (late && (contact === undefined || contact > late.window[0])) {
        const extra = fixedContact(move, late.window, late, targetRadius)
        if (extra !== undefined) contact = Math.min(contact ?? Infinity, extra)
      }
      const marker = opening.time
      if (!evaluateDistance && (contact === undefined || opening.sampledIntervals) && typeof marker === "number")
        contact = marker
      // Overlap-driven hits retain their old interrupt key without imposing it as a minimum time.
      if (animated && opening.sweep !== "overlap" && contact !== undefined && typeof marker === "number")
        contact = Math.max(marker, contact)
      if (
        definition.onHitPath &&
        contact !== undefined &&
        contact <= duration &&
        duration > definition.onHitPath[0][0]
      ) {
        const continuation = definition.onHitPath
        current.next = buildPhase(definition, continuation, distanceAt(current, continuation[0][0])).move
        current = current.next
      }
      if (definition.onContact && contact !== undefined && contact <= duration) {
        // The impact animation keeps the lunge's facing and starts at the point of contact.
        const separation = distanceAt(move, contact)
        const impact = definition.onContact
        const limit = Math.min(separation, definition.stopAt ?? -Infinity)
        let position = separation
        current.next = {
          times: impact.map(([time]) => contact + time),
          // Discard blocked travel so recoil starts immediately at the turn.
          distances: impact.map(([, travel], index) => {
            const delta = travel - (impact[index - 1]?.[1] ?? 0)
            position = Math.max(limit, position - delta)
            return position
          }),
        }
        current = current.next
      } else if (!definition.onContact && contact !== undefined && typeof marker === "number") {
        // An explicit recovery cue can be later than the opening damage marker.
        const cue = actions.find(action => action.sweep && action.type === "interrupt")?.time
        const cancelMarker = typeof cue === "number" ? cue : marker
        const cancelTime = typeof cue === "number" ? Math.max(cue, contact) : contact
        move.contact = { marker: cancelMarker, time: cancelTime }
        // A cancel on the hit follows that hit. A separate earlier cancel still cuts the sweep short.
        if (duration === cancelMarker) {
          // A route's end trigger settles after its last hit, even when the hit cancel moves.
          for (const action of actions) {
            if (action.type === "trigger" && !action.requiresHit && action.time === duration) action.time = cancelTime
          }
          duration = cancelTime
        }
      }
      for (const action of actions) {
        // A missed opener can select a different continuation on a full cast.
        if (contact === undefined && Array.isArray(action.missHitbox)) action.hitbox = action.missHitbox
        if (!action.sweep && !(action.requiresHit && action.time === marker)) continue
        if (contact === undefined || contact > duration + tolerance) action.type = "inactive"
        else if ((definition.onContact || action.time !== marker) && typeof action.time === "number") {
          // Keep fixed impact markers and later hit registrations from firing before they open.
          action.time = Math.max(action.time, Math.min(contact, duration))
        } else action.time = Math.min(contact, duration)
      }
    }
  }
  // A moving attachment has its own active interval per hit. Its grants share the same contact.
  for (const hit of actions) {
    if (hit === opening || !Array.isArray(hit.hitbox) || !Array.isArray(hit.hitbox[0])) continue
    const marker = Number(hit.time)
    const radius = hit.targetCenterOnly ? 0 : targetRadius
    const contact = hit.sampledIntervals
      ? sampledContact(move, hit.hitbox, radius)
      : firstContact(move, hit.hitbox, radius)
    if (
      opening?.sweep === "overlap" &&
      duration === marker &&
      contact !== undefined &&
      contact > duration + tolerance
    ) {
      move.contact = { marker, time: contact }
      duration = contact
    }
    for (const action of actions) {
      const delay = Number(action.hitDelay ?? 0)
      // Simultaneous strikes can have distinct colliders and rewards (one per blade).
      if (action !== hit && !(action.requiresHit && !action.hitbox && action.time === marker + delay)) continue
      action.sweep = true
      if (contact === undefined || contact > duration + tolerance) {
        if (evaluateDistance) action.type = "inactive"
      } else {
        const hitTime = Math.max(marker, Math.min(contact, duration))
        if (action.requiresHit && action.queueTime === marker) action.queueTime = hitTime
        action.time = hitTime + delay
      }
    }
  }
  const stop = distanceAt(current, duration)
  const count = current.times.findIndex(time => time >= duration)
  if (count >= 0) {
    current.times.length = current.distances.length = count
    current.times.push(duration)
    current.distances.push(stop)
  }
  for (let phase: Movement | undefined = move; phase; phase = phase.next) {
    phase.times = phase.times.map(time => startTime + adjust(time))
  }
  return move
}
