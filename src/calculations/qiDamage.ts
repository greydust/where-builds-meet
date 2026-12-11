export type AdditionalQiDamage = number | { player?: number; other?: number; boss?: number }

export type QiHit = { rate: number; additionalDamage?: AdditionalQiDamage; hitWeight?: number }

type QiDamageInput = {
  hpDamage: number
  targetMaxHP: number
  attackerCoefficient: number
  targetCoefficient: number
  flatQi: number
  enhancement: number
  defense: number
  additionalDamageCoefficient: number
  targetClass: "player" | "other" | "boss"
  hit: QiHit
  hitProbability?: number
  ratios?: number[]
  flatAdjustment?: number
}

export function calculateQiDamage(input: QiDamageInput) {
  let upRate = 1
  let reductionRate = 1
  for (const ratio of input.ratios ?? []) {
    if (ratio > 0) upRate += ratio
    else reductionRate *= 1 + ratio
  }

  const correction =
    Math.min(1.5, 1 + input.enhancement / 1000) * Math.max(0, 1 - input.defense / 1000) * upRate * reductionRate
  const probability = input.hitProbability ?? 1
  const hpPercentage = (100 * input.hpDamage) / input.targetMaxHP
  const base =
    (hpPercentage * input.attackerCoefficient * input.targetCoefficient + input.flatQi * probability) *
    input.hit.rate *
    correction
  const additional = input.hit.additionalDamage
  const amount = typeof additional === "number" ? additional : (additional?.[input.targetClass] ?? 0)
  const extra = amount * input.additionalDamageCoefficient * (input.hit.hitWeight ?? 0) * correction
  return base + (extra + (input.flatAdjustment ?? 0)) * probability
}
