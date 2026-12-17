// The HFA taxonomy: the id the app assigns an entry the copilot creates, and
// what deleting a category does to its sub-categories and indicators, on a
// throwaway database built from _main_database.sql, dropped afterwards.
//
//   deno task test:files server/tests/hfa_taxonomy_test.ts

import { assert, assertEquals } from "@std/assert";
import { nextHfaTaxonomyId } from "lib";
import { deleteHfaIndicatorCategory } from "../db/instance/hfa_indicators.ts";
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

Deno.test("deleting a category", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_indicator_categories (id, label, sort_order)
      VALUES ('finance', 'Finance', 0), ('staff', 'Staff', 1)
    `;
    await db`
      INSERT INTO hfa_indicator_sub_categories (id, category_id, label, sort_order)
      VALUES ('budget', 'finance', 'Budget', 0),
        ('fees', 'finance', 'Fees', 1),
        ('doctors', 'staff', 'Doctors', 0)
    `;
    await db`
      INSERT INTO hfa_indicators
        (indicator_id, category_id, sub_category_id, definition, type, aggregation, sort_order)
      VALUES ('ind001', 'finance', 'budget', 'Has a budget', 'binary', 'avg', 0),
        ('ind002', 'finance', NULL, 'Charges fees', 'binary', 'avg', 1),
        ('ind003', 'staff', 'doctors', 'Has a doctor', 'binary', 'avg', 2)
    `;
    const updatedAt = async () => [
      ...await db`
        SELECT indicator_id, updated_at::text FROM hfa_indicators
        ORDER BY indicator_id
      `,
    ];
    const before = await updatedAt();

    await t.step(
      "takes its sub-categories and clears its indicators' category and sub-category, moving no updated_at",
      async () => {
        const res = await deleteHfaIndicatorCategory(db, "finance");
        assert(res.success, res.success ? "" : res.err);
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
          [{ id: "doctors" }],
        );
        assertEquals(
          [
            ...await db`
              SELECT indicator_id, category_id, sub_category_id
              FROM hfa_indicators ORDER BY indicator_id
            `,
          ],
          [
            {
              indicator_id: "ind001",
              category_id: null,
              sub_category_id: null,
            },
            {
              indicator_id: "ind002",
              category_id: null,
              sub_category_id: null,
            },
            {
              indicator_id: "ind003",
              category_id: "staff",
              sub_category_id: "doctors",
            },
          ],
        );
        assertEquals(await updatedAt(), before);
      },
    );
  });
});
