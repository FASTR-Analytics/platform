// The HFA taxonomy: the id the app assigns an entry the copilot creates, and
// what deleting a category, a sub-category or a variant item does to its
// indicators, on a throwaway database built from _main_database.sql, dropped
// afterwards.
//
//   deno task test:files server/tests/hfa_taxonomy_test.ts

import { assert, assertEquals } from "@std/assert";
import { type APIResponseNoData, nextHfaTaxonomyId } from "lib";
import {
  deleteHfaIndicatorCategory,
  deleteHfaIndicatorSubCategory,
  deleteHfaIndicatorVariantItem,
} from "../db/instance/hfa_indicators.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "hfa_taxonomy_test_";

Deno.test("a created taxonomy entry's id comes from its label", () => {
  const free = (taken: string[]) => (id: string) => !taken.includes(id);
  assertEquals(
    nextHfaTaxonomyId("Human resources", "category", free([])),
    "human_resources",
  );
  assertEquals(
    nextHfaTaxonomyId("Santé maternelle", "category", free([])),
    "sante_maternelle",
  );
  assertEquals(
    nextHfaTaxonomyId(
      "Human resources",
      "category",
      free(["human_resources", "human_resources_2"]),
    ),
    "human_resources_3",
  );
  assertEquals(
    nextHfaTaxonomyId("24/7 services", "service_category", free([])),
    "service_category_247_services",
  );
  assertEquals(
    nextHfaTaxonomyId("¿?", "variant_item", free([])),
    "variant_item",
  );
  const long = nextHfaTaxonomyId("a".repeat(80), "variant_group", free([]));
  assertEquals(long, "a".repeat(56));
});

Deno.test("a taxonomy delete moves the updated_at of each indicator it changes", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R1', '202401', 0)
    `;
    await db`
      INSERT INTO hfa_indicator_categories (id, label, sort_order)
      VALUES ('finance', 'Finance', 0), ('staff', 'Staff', 1)
    `;
    await db`
      INSERT INTO hfa_indicator_sub_categories (id, category_id, label, sort_order)
      VALUES ('budget', 'finance', 'Budget', 0),
        ('fees', 'finance', 'Fees', 1),
        ('doctors', 'staff', 'Doctors', 0),
        ('nurses', 'staff', 'Nurses', 1)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_groups (id, label, sort_order)
      VALUES ('strategy', 'Strategy', 0)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_items (id, group_id, label, sort_order)
      VALUES ('fixed', 'strategy', 'Fixed', 0), ('mobile', 'strategy', 'Mobile', 1)
    `;
    await db`
      INSERT INTO hfa_indicators
        (indicator_id, category_id, sub_category_id, variant_group_id, definition, type, aggregation, sort_order)
      VALUES ('ind001', 'finance', 'budget', NULL, 'Has a budget', 'binary', 'avg', 0),
        ('ind002', 'finance', NULL, NULL, 'Charges fees', 'binary', 'avg', 1),
        ('ind003', 'staff', 'doctors', NULL, 'Has a doctor', 'binary', 'avg', 2),
        ('ind004', NULL, NULL, 'strategy', 'Vaccinates', 'binary', 'avg', 3),
        ('ind005', 'finance', 'nurses', NULL, 'Pays nurses', 'binary', 'avg', 4),
        ('ind006', 'staff', 'nurses', NULL, 'Has a nurse', 'binary', 'avg', 5),
        ('ind007', 'staff', 'fees', NULL, 'Pays staff fees', 'binary', 'avg', 6)
    `;
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code)
      VALUES ('ind004', 'R1', 'a == 1')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
      VALUES ('ind004', 'R1', 'fixed', 'b == 1'), ('ind004', 'R1', 'mobile', 'c == 1')
    `;
    const stamps = async () =>
      new Map(
        (await db<{ indicator_id: string; updated_at: string }[]>`
          SELECT indicator_id, updated_at::text FROM hfa_indicators
        `).map((r) => [r.indicator_id, r.updated_at]),
      );
    const movedBy = async (del: () => Promise<APIResponseNoData>) => {
      const before = await stamps();
      const res = await del();
      assert(res.success, res.success ? "" : res.err);
      return [...await stamps()]
        .filter(([id, at]) => before.get(id) !== at)
        .map(([id]) => id)
        .sort();
    };
    const fields = async () => [
      ...await db`
        SELECT indicator_id, category_id, sub_category_id
        FROM hfa_indicators ORDER BY indicator_id
      `,
    ];

    await t.step(
      "a sub-category's delete clears it from its indicators",
      async () => {
        assertEquals(
          await movedBy(() => deleteHfaIndicatorSubCategory(db, "doctors")),
          ["ind003"],
        );
        assertEquals((await fields())[2], {
          indicator_id: "ind003",
          category_id: "staff",
          sub_category_id: null,
        });
      },
    );

    await t.step(
      "a variant item's delete takes its indicators' code for it",
      async () => {
        assertEquals(
          await movedBy(() => deleteHfaIndicatorVariantItem(db, "mobile")),
          ["ind004"],
        );
        assertEquals(
          [
            ...await db`
            SELECT item_id FROM hfa_indicator_variant_code ORDER BY item_id
          `,
          ],
          [{ item_id: "fixed" }],
        );
      },
    );

    await t.step(
      "a category's delete takes its sub-categories and clears its indicators' category and sub-category, and each of its sub-categories from the indicators that have it",
      async () => {
        assertEquals(
          await movedBy(() => deleteHfaIndicatorCategory(db, "finance")),
          ["ind001", "ind002", "ind005", "ind007"],
        );
        assertEquals(
          [...await db`SELECT id FROM hfa_indicator_categories ORDER BY id`],
          [{ id: "staff" }],
        );
        assertEquals(
          [
            ...await db`
              SELECT id FROM hfa_indicator_sub_categories ORDER BY id
            `,
          ],
          [{ id: "nurses" }],
        );
        assertEquals(await fields(), [
          { indicator_id: "ind001", category_id: null, sub_category_id: null },
          { indicator_id: "ind002", category_id: null, sub_category_id: null },
          {
            indicator_id: "ind003",
            category_id: "staff",
            sub_category_id: null,
          },
          { indicator_id: "ind004", category_id: null, sub_category_id: null },
          { indicator_id: "ind005", category_id: null, sub_category_id: null },
          {
            indicator_id: "ind006",
            category_id: "staff",
            sub_category_id: "nurses",
          },
          {
            indicator_id: "ind007",
            category_id: "staff",
            sub_category_id: null,
          },
        ]);
      },
    );
  });
});
