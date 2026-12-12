import * as v from "valibot"

export const officialGearRoleSchema = v.looseObject({ wearEquipsDetailed: v.record(v.string(), v.unknown()) })

const decimalIdSchema = v.pipe(v.string(), v.regex(/^\d+$/))

export const uidLoadoutSchema = v.object({
  uid: decimalIdSchema,
  playerName: v.nullish(v.string()),
  region: v.pipe(v.string(), v.nonEmpty()),
  gear: v.array(
    v.object({
      slot: decimalIdSchema,
      itemId: decimalIdSchema,
      baseAttributes: v.record(v.string(), v.unknown()),
      affixes: v.array(v.object({ affixId: decimalIdSchema, value: v.pipe(v.number(), v.finite()) })),
      suffixId: v.nullable(decimalIdSchema),
    }),
  ),
  combatPlan: v.object({ mainMartialArt: v.unknown(), secondaryMartialArt: v.unknown(), innerWaySlots: v.unknown() }),
})

export type UidLoadout = v.InferOutput<typeof uidLoadoutSchema>
