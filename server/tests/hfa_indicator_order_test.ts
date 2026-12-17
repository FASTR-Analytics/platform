// The HFA set order: what reorderHfaIndicators refuses and writes, what it
// leaves as it was (every indicator's updated_at, the review rows, the basis)
// and the stamp it moves, and that creates go at the end of the set and an
// update keeps its place, on a throwaway database built from
// _main_database.sql, dropped afterwards.
//
//   deno task test:files server/tests/hfa_indicator_order_test.ts

import { assert, assertEquals, assertNotEquals } from "@std/assert";
import { hfaIndicatorBasis, type HfaIndicatorFields } from "lib";
import type { Sql } from "postgres";
import {
  batchUploadHfaIndicators,
  createHfaIndicator,
  deleteHfaIndicators,
  getHfaIndicators,
  reorderHfaIndicators,
  updateHfaIndicator,
  verifyHfaIndicator,
} from "../db/instance/hfa_indicators.ts";
import {
  getHfaIndicatorReviewsVersion,
  getHfaIndicatorsVersion,
} from "../db/instance/instance.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "hfa_indicator_order_test_";

const fields = (
  definition: string,
): Omit<HfaIndicatorFields, "indicatorId"> => ({
  categoryId: null,
  subCategoryId: null,
  serviceCategoryIds: [],
  shortLabel: "",
  definition,
  type: "binary",
  aggregation: "avg",
  variantGroupId: null,
});

async function order(db: Sql): Promise<[string, number][]> {
  const res = await getHfaIndicators(db);
  if (!res.success) throw new Error(res.err);
  return res.data.map((i) => [i.indicatorId, i.sortOrder]);
}

async function basisOf(db: Sql, indicatorId: string): Promise<string> {
  const res = await getHfaIndicators(db);
  if (!res.success) throw new Error(res.err);
  const indicator = res.data.find((i) => i.indicatorId === indicatorId);
  if (indicator === undefined) throw new Error(`No ${indicatorId}`);
  return hfaIndicatorBasis(indicator, [], []);
}

// Every indicator's updated_at and every review row, as text.
async function untouched(db: Sql): Promise<unknown[]> {
  return [
    ...await db`
      SELECT indicator_id, updated_at::text FROM hfa_indicators
      ORDER BY indicator_id
    `,
    ...await db`
      SELECT indicator_id, state, confidence, note,
        indicator_updated_at::text, updated_at::text
      FROM hfa_indicator_reviews ORDER BY indicator_id
    `,
  ];
}

Deno.test("HFA indicator set order", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_indicators (indicator_id, definition, type, aggregation, sort_order)
      VALUES ('ind001', 'First', 'binary', 'avg', 0),
        ('ind002', 'Second', 'binary', 'avg', 1),
        ('ind003', 'Third', 'binary', 'avg', 2)
    `;
    await db`
      INSERT INTO hfa_indicator_reviews
        (indicator_id, state, confidence, note, indicator_updated_at)
      SELECT indicator_id, 'needs_human_verification', 'quick_check',
        'Right as it is.', updated_at
      FROM hfa_indicators WHERE indicator_id = 'ind001'
    `;
    await db`
      INSERT INTO hfa_indicator_reviews (indicator_id, state, indicator_updated_at)
      SELECT indicator_id, 'verified', updated_at
      FROM hfa_indicators WHERE indicator_id = 'ind002'
    `;

    await t.step(
      "an order that misses an indicator, names one twice or names an unknown id is refused, and nothing is written",
      async () => {
        const before = await order(db);
        const refusal = async (ids: string[]) => {
          const res = await reorderHfaIndicators(db, ids);
          assert(!res.success);
          return res.err;
        };
        assertEquals(
          await refusal(["ind002", "ind001"]),
          "The order must name every indicator exactly once; missing: ind003.",
        );
        assertEquals(
          await refusal(["ind001", "ind002", "ind003", "ind001"]),
          "The order must name every indicator exactly once; named twice: ind001.",
        );
        assertEquals(
          await refusal(["ind001", "ind002", "ind003", "ind999"]),
          "The order must name every indicator exactly once; unknown: ind999.",
        );
        assertEquals(
          await refusal(["ind002", "ind002", "ind999"]),
          "The order must name every indicator exactly once; named twice: ind002; unknown: ind999; missing: ind001, ind003.",
        );
        assertEquals(await order(db), before);
      },
    );

    await t.step(
      "the order is written as sort orders 0 to n-1 and moves the HFA indicators version, and no indicator's updated_at, review row or basis",
      async () => {
        const version = await getHfaIndicatorsVersion(db);
        const reviewsVersion = await getHfaIndicatorReviewsVersion(db);
        const rows = await untouched(db);
        const seen = await basisOf(db, "ind001");

        const res = await reorderHfaIndicators(db, [
          "ind003",
          "ind001",
          "ind002",
        ]);
        assert(res.success);

        assertEquals(await order(db), [
          ["ind003", 0],
          ["ind001", 1],
          ["ind002", 2],
        ]);
        assertEquals(await untouched(db), rows);
        assertEquals(await getHfaIndicatorReviewsVersion(db), reviewsVersion);
        assertNotEquals(await getHfaIndicatorsVersion(db), version);
        assert((await verifyHfaIndicator(db, "ind001", seen)).success);
      },
    );

    await t.step(
      "a create goes at the end of the set, after the highest sort order, and an update keeps its place",
      async () => {
        assert((await deleteHfaIndicators(db, ["ind001"])).success);
        const res = await createHfaIndicator(db, fields("Fourth"));
        assert(res.success);
        const fourth = res.data.indicatorId;
        const batch = await batchUploadHfaIndicators(
          db,
          [{ indicatorId: "ind900", ...fields("Fifth") }],
          [],
          [],
          [{ indicatorId: "ind900", confidence: "quick_check", note: "New." }],
        );
        assert(batch.success);
        const update = await updateHfaIndicator(db, {
          indicatorId: "ind003",
          ...fields("Third, edited"),
        });
        assert(update.success);
        assertEquals(await order(db), [
          ["ind003", 0],
          ["ind002", 2],
          [fourth, 3],
          ["ind900", 4],
        ]);
      },
    );
  });
});
