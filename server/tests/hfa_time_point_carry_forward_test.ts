// A new time point's code: each indicator's code, filter and variant code
// from the latest earlier round with code for it, on a throwaway database
// built from _main_database.sql, dropped afterwards.
//
//   deno task test:files server/tests/hfa_time_point_carry_forward_test.ts

import { assertEquals } from "@std/assert";
import type { Sql } from "postgres";
import { carryHfaIndicatorCodeForward } from "../db/instance/hfa_indicators.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "hfa_time_point_carry_forward_test_";

async function codeIn(db: Sql, timePoint: string): Promise<string[]> {
  const rows = await db<{ row: string }[]>`
    SELECT indicator_id || ': ' || code || ' | ' || COALESCE(filter_code, '-') AS row
    FROM hfa_indicator_code WHERE time_point = ${timePoint}
    ORDER BY indicator_id
  `;
  return rows.map((r) => r.row);
}

async function variantCodeIn(db: Sql, timePoint: string): Promise<string[]> {
  const rows = await db<{ row: string }[]>`
    SELECT indicator_id || '/' || item_id || ': ' || code AS row
    FROM hfa_indicator_variant_code WHERE time_point = ${timePoint}
    ORDER BY indicator_id, item_id
  `;
  return rows.map((r) => r.row);
}

Deno.test("HFA time point carry-forward", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R2', '202102', 2), ('R1', '202001', 1), ('R3', '202203', 3)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_groups (id, label) VALUES ('grp', 'Group')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_items (id, group_id, label)
      VALUES ('item_a', 'grp', 'A'), ('item_b', 'grp', 'B')
    `;
    await db`
      INSERT INTO hfa_indicators
        (indicator_id, definition, type, aggregation, sort_order, variant_group_id)
      VALUES ('ind001', 'Asked in R1 only', 'binary', 'avg', 0, 'grp'),
        ('ind002', 'Asked in R1 and R2', 'binary', 'avg', 1, 'grp'),
        ('ind003', 'Blank in R2', 'binary', 'avg', 2, NULL),
        ('ind004', 'Never asked', 'binary', 'avg', 3, NULL)
    `;
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
      VALUES ('ind001', 'R1', 'a == 1', 'f == 1'),
        ('ind002', 'R1', 'b_old == 1', NULL),
        ('ind002', 'R2', 'b_new == 1', 'g == 1'),
        ('ind003', 'R1', 'c == 1', NULL),
        ('ind003', 'R2', E' \n', NULL)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
      VALUES ('ind001', 'R1', 'item_a', 'a_a == 1'),
        ('ind002', 'R1', 'item_a', 'b_old_a == 1'),
        ('ind002', 'R2', 'item_b', 'b_new_b == 1')
    `;

    await carryHfaIndicatorCodeForward(db, "R3");

    await t.step(
      "each indicator's code and filter come from the latest other round with code for it",
      async () => {
        assertEquals(await codeIn(db, "R3"), [
          "ind001: a == 1 | f == 1",
          "ind002: b_new == 1 | g == 1",
          "ind003: c == 1 | -",
        ]);
      },
    );

    await t.step(
      "variant code comes from that same round, and only from it",
      async () => {
        assertEquals(await variantCodeIn(db, "R3"), [
          "ind001/item_a: a_a == 1",
          "ind002/item_b: b_new_b == 1",
        ]);
      },
    );

    await t.step("the rounds copied from are unchanged", async () => {
      assertEquals(await codeIn(db, "R2"), [
        "ind002: b_new == 1 | g == 1",
        "ind003:  \n | -",
      ]);
    });
  });
});
