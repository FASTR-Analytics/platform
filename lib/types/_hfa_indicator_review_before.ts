// The stored shape of hfa_indicator_reviews.before_edit: the indicator as it
// was before the AI's first edit since it was last at needs AI verification or
// verified, or "created" when the AI created it. A schema of its own, never
// built from a route schema: a stored row keeps this shape until a data
// transform rewrites it, whatever the API does.

import { z } from "zod";

const beforeIndicatorSchema = z.strictObject({
  categoryId: z.string().nullable(),
  subCategoryId: z.string().nullable(),
  serviceCategoryIds: z.array(z.string()),
  shortLabel: z.string(),
  definition: z.string(),
  type: z.enum(["binary", "numeric"]),
  aggregation: z.enum(["sum", "avg"]),
  variantGroupId: z.string().nullable(),
});

const beforeCodeSchema = z.strictObject({
  timePoint: z.string(),
  code: z.string(),
  filterCode: z.string().optional(),
});

const beforeVariantCodeSchema = z.strictObject({
  timePoint: z.string(),
  itemId: z.string(),
  code: z.string(),
});

export const hfaIndicatorReviewBeforeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("created") }),
  z.strictObject({
    kind: z.literal("edited"),
    indicator: beforeIndicatorSchema,
    code: z.array(beforeCodeSchema),
    variantCode: z.array(beforeVariantCodeSchema),
  }),
]);

export type HfaIndicatorReviewBefore = z.infer<
  typeof hfaIndicatorReviewBeforeSchema
>;

export function parseHfaIndicatorReviewBefore(
  raw: string,
): HfaIndicatorReviewBefore {
  return hfaIndicatorReviewBeforeSchema.parse(JSON.parse(raw));
}
