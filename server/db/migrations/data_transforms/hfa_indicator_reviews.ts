// Table:  hfa_indicator_reviews
// Column: before_edit (JSON)
// Schema: lib/types/_hfa_indicator_review_before.ts
//         → hfaIndicatorReviewBeforeSchema
//
// No transform blocks yet: every stored snapshot has the current shape, so a
// row that fails the schema is a defect, and it stops the boot.

import { hfaIndicatorReviewBeforeSchema } from "lib";
import type { Sql } from "postgres";
import type { MigrationStats } from "./po_config.ts";

export async function migrateHfaIndicatorReviews(
  tx: Sql,
): Promise<MigrationStats> {
  const rows = await tx<{ indicator_id: string; before_edit: string }[]>`
    SELECT indicator_id, before_edit FROM hfa_indicator_reviews
    WHERE before_edit IS NOT NULL
  `;
  for (const row of rows) {
    const result = hfaIndicatorReviewBeforeSchema.safeParse(
      JSON.parse(row.before_edit),
    );
    if (!result.success) {
      throw new Error(
        `hfa_indicator_reviews: indicator ${row.indicator_id} has a before_edit that does not validate: ${result.error.message}`,
      );
    }
  }
  return { rowsChecked: rows.length, rowsTransformed: 0 };
}
