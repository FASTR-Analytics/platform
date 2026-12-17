// The HFA taxonomy: the id the app assigns an entry the copilot creates, how
// the copilot's batch of creates, renames and reorders is checked, and what
// deleting a category, a sub-category, a service category or a variant item
// does to its indicators, as the copilot's delete states it beforehand, on a
// throwaway database built from _main_database.sql, dropped afterwards.
//
//   deno task test:files server/tests/hfa_taxonomy_test.ts

import { assert, assertEquals } from "@std/assert";
import {
  type APIResponseNoData,
  type APIResponseWithData,
  checkHfaTaxonomyDeletes,
  type HfaIndicatorFields,
  hfaTaxonomyDeleteEffects,
  hfaTaxonomyEntries,
  type HfaTaxonomyKind,
  nextHfaTaxonomyId,
  planHfaTaxonomyWrites,
} from "lib";
import {
  deleteHfaIndicatorCategory,
  deleteHfaIndicatorServiceCategory,
  deleteHfaIndicatorSubCategory,
  deleteHfaIndicatorVariantItem,
  getAllHfaIndicatorVariantCode,
  getHfaIndicatorCategories,
  getHfaIndicators,
  getHfaIndicatorServiceCategories,
  getHfaIndicatorSubCategories,
  getHfaIndicatorVariantGroups,
  getHfaIndicatorVariantItems,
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

const indicator = (
  indicatorId: string,
  variantGroupId: string | null,
): HfaIndicatorFields => ({
  indicatorId,
  categoryId: null,
  subCategoryId: null,
  serviceCategoryIds: [],
  shortLabel: "",
  definition: indicatorId,
  type: "binary",
  aggregation: "avg",
  variantGroupId,
});

const START = hfaTaxonomyEntries({
  categories: [
    { id: "finance", label: "Finance", sortOrder: 0 },
    { id: "staff", label: "Staff", sortOrder: 1 },
  ],
  subCategories: [
    { id: "budget", categoryId: "finance", label: "Budget", sortOrder: 0 },
  ],
  serviceCategories: [],
  variantGroups: [{ id: "strategy", label: "Strategy", sortOrder: 0 }],
  variantItems: [
    { id: "fixed", groupId: "strategy", label: "Fixed", sortOrder: 0 },
  ],
});
const AROUND = {
  indicators: [indicator("ind001", "strategy")],
  variableIds: new Set(["ind001__mobile"]),
};

Deno.test("a taxonomy batch's creates take the next free id and go last in their list", () => {
  assertEquals(
    planHfaTaxonomyWrites(
      [
        { op: "create", kind: "category", label: "Santé maternelle" },
        {
          op: "create",
          kind: "sub_category",
          categoryId: "finance",
          label: "Fees",
        },
        { op: "create", kind: "category", label: "ind001" },
        {
          op: "create",
          kind: "variant_item",
          groupId: "strategy",
          label: "Mobile",
        },
        { op: "rename", kind: "category", id: "staff", label: "Staff" },
      ],
      START,
      AROUND,
    ),
    {
      planned: [
        {
          done:
            'Created category sante_maternelle "Santé maternelle", last in the categories.',
          write: {
            op: "create",
            entry: {
              kind: "category",
              id: "sante_maternelle",
              label: "Santé maternelle",
              sortOrder: 2,
            },
          },
        },
        {
          done:
            'Created sub-category fees "Fees", last in the sub-categories of category finance.',
          write: {
            op: "create",
            entry: {
              kind: "sub_category",
              id: "fees",
              label: "Fees",
              sortOrder: 1,
              parentId: "finance",
            },
          },
        },
        {
          done: 'Created category ind001_2 "ind001", last in the categories.',
          write: {
            op: "create",
            entry: {
              kind: "category",
              id: "ind001_2",
              label: "ind001",
              sortOrder: 3,
            },
          },
        },
        {
          done:
            'Created variant item mobile_2 "Mobile", last in the items of variant group strategy.',
          write: {
            op: "create",
            entry: {
              kind: "variant_item",
              id: "mobile_2",
              label: "Mobile",
              sortOrder: 1,
              parentId: "strategy",
            },
          },
        },
        {
          done: 'No change: category staff "Staff" already has that label.',
          write: undefined,
        },
      ],
      problems: [],
    },
  );
});

Deno.test("a taxonomy batch names every problem, each operation checked against what the ones before it leave", () => {
  const { problems } = planHfaTaxonomyWrites(
    [
      { op: "create", kind: "category", label: "Health" },
      {
        op: "create",
        kind: "sub_category",
        categoryId: "nope",
        label: "Fees",
      },
      { op: "create", kind: "category", label: "FINANCE" },
      { op: "rename", kind: "variant_group", id: "nope", label: "Other" },
      {
        op: "reorder",
        kind: "category",
        orderedIds: ["staff", "finance", "health"],
      },
      {
        op: "reorder",
        kind: "category",
        orderedIds: ["staff", "staff", "nope"],
      },
    ],
    START,
    AROUND,
  );
  assertEquals(problems, [
    'Operation 2 (create sub-category): no category "nope". Ids: finance, staff, health.',
    'Operation 3 (create category): "FINANCE" is already the label of category finance "Finance" in its list.',
    'Operation 4 (rename variant group): no variant group "nope". Ids: strategy.',
    "Operation 6 (reorder category): a reorder names every id of the categories exactly once. Named twice: staff. Not in the list: nope. Missing: finance, health.",
  ]);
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
      INSERT INTO hfa_indicator_service_categories (id, label, sort_order)
      VALUES ('outreach', 'Outreach', 0)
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
      UPDATE hfa_indicators SET service_category_ids = '["outreach"]'
      WHERE indicator_id = 'ind002'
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
    const data = <T>(res: APIResponseWithData<T>): T => {
      assert(res.success, res.success ? "" : res.err);
      return res.data;
    };
    const stated = async (kind: HfaTaxonomyKind, id: string) => {
      const entries = hfaTaxonomyEntries({
        categories: data(await getHfaIndicatorCategories(db)),
        subCategories: data(await getHfaIndicatorSubCategories(db)),
        serviceCategories: data(await getHfaIndicatorServiceCategories(db)),
        variantGroups: data(await getHfaIndicatorVariantGroups(db)),
        variantItems: data(await getHfaIndicatorVariantItems(db)),
      });
      const indicators = data(await getHfaIndicators(db));
      const { deletes, problems } = checkHfaTaxonomyDeletes(
        [{ kind, id }],
        entries,
        indicators,
      );
      assertEquals(problems, []);
      return hfaTaxonomyDeleteEffects(
        deletes,
        entries,
        indicators,
        await getAllHfaIndicatorVariantCode(db),
      ).changed.map((c) => c.indicator.indicatorId).sort();
    };
    const movedBy = async (
      kind: HfaTaxonomyKind,
      id: string,
      del: (sql: typeof db, id: string) => Promise<APIResponseNoData>,
    ) => {
      const named = await stated(kind, id);
      const before = await stamps();
      const res = await del(db, id);
      assert(res.success, res.success ? "" : res.err);
      const moved = [...await stamps()]
        .filter(([id, at]) => before.get(id) !== at)
        .map(([id]) => id)
        .sort();
      assertEquals(named, moved);
      return moved;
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
          await movedBy(
            "sub_category",
            "doctors",
            deleteHfaIndicatorSubCategory,
          ),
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
          await movedBy(
            "variant_item",
            "mobile",
            deleteHfaIndicatorVariantItem,
          ),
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
      "a service category's delete removes it from its indicators' service categories",
      async () => {
        assertEquals(
          await movedBy(
            "service_category",
            "outreach",
            deleteHfaIndicatorServiceCategory,
          ),
          ["ind002"],
        );
        assertEquals(
          [
            ...await db`
              SELECT service_category_ids FROM hfa_indicators
              WHERE indicator_id = 'ind002'
            `,
          ],
          [{ service_category_ids: "[]" }],
        );
      },
    );

    await t.step(
      "a category's delete takes its sub-categories and clears its indicators' category and sub-category, and each of its sub-categories from the indicators that have it",
      async () => {
        assertEquals(
          await movedBy("category", "finance", deleteHfaIndicatorCategory),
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
