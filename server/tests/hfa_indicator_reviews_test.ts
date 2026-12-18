// The HFA indicator reviews table, its read, its stamp, the reset at survey
// import, the boot sweep of its stored before snapshots, the rows the AI's
// writes record, the basis the copilot's update and create results print, and
// a person's verification, on a throwaway database built from
// _main_database.sql on the dev postgres, dropped afterwards.
//
//   deno task test:files server/tests/hfa_indicator_reviews_test.ts

import {
  assert,
  assertEquals,
  assertNotEquals,
  assertRejects,
} from "@std/assert";
import {
  type APIResponseNoData,
  type APIResponseWithData,
  checkHfaIndicatorUpdates,
  formatHfaUpdateResult,
  type HfaIndicator,
  hfaIndicatorBasis,
  type HfaIndicatorConfidence,
  type HfaIndicatorReviewBefore,
  hfaUpdateSaveEntries,
  type WriteState,
} from "lib";
import type { Sql, TransactionSql } from "postgres";
import {
  batchUploadHfaIndicators,
  deleteHfaIndicators,
  getAllHfaIndicatorCode,
  getAllHfaIndicatorVariantCode,
  getHfaDictionaryForValidation,
  getHfaIndicatorCategories,
  getHfaIndicatorCode,
  getHfaIndicatorReviews,
  getHfaIndicators,
  getHfaIndicatorServiceCategories,
  getHfaIndicatorSubCategories,
  getHfaIndicatorVariantCode,
  getHfaIndicatorVariantGroups,
  getHfaIndicatorVariantItems,
  type HfaIndicatorReviewedEntry,
  resetHfaIndicatorReviewsForTimePoint,
  saveHfaIndicatorFull,
  saveHfaIndicatorsBatch,
  updateHfaIndicator,
  verifyHfaIndicator,
} from "../db/instance/hfa_indicators.ts";
import { getHfaIndicatorReviewsVersion } from "../db/instance/instance.ts";
import { migrateHfaIndicatorReviews } from "../db/migrations/data_transforms/hfa_indicator_reviews.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "hfa_indicator_reviews_test_";

const EDITED: HfaIndicatorReviewBefore = {
  kind: "edited",
  indicator: {
    categoryId: null,
    subCategoryId: null,
    serviceCategoryIds: ["anc"],
    shortLabel: "Water",
    definition: "Facilities with water",
    type: "binary",
    aggregation: "avg",
    variantGroupId: "vg",
  },
  code: [{ timePoint: "R1", code: "wat_01 == 1", filterCode: "open == 1" }],
  variantCode: [{ timePoint: "R1", itemId: "urban", code: "wat_02 == 1" }],
};

const indicator = (indicatorId: string): HfaIndicator => ({
  indicatorId,
  categoryId: null,
  subCategoryId: null,
  serviceCategoryIds: [],
  shortLabel: "Edited",
  definition: indicatorId,
  type: "binary",
  aggregation: "avg",
  sortOrder: 0,
  variantGroupId: null,
});

type ReviewRow =
  | {
    state: "needs_human_verification";
    confidence: HfaIndicatorConfidence | null;
    note: string | null;
    before?: HfaIndicatorReviewBefore;
  }
  | { state: "verified"; note?: string };

// Copies the indicator's updated_at in SQL: a JS Date holds milliseconds
// and the stamp microseconds, so a copy through one is never current.
async function writeReview(
  db: Sql,
  indicatorId: string,
  row: ReviewRow,
): Promise<void> {
  const confidence = row.state === "verified" ? null : row.confidence;
  const before = row.state === "verified" || row.before === undefined
    ? null
    : JSON.stringify(row.before);
  await db`
    INSERT INTO hfa_indicator_reviews
      (indicator_id, state, confidence, note, before_edit, indicator_updated_at)
    SELECT indicator_id, ${row.state}, ${confidence}, ${
    row.note ?? null
  }, ${before}, updated_at
    FROM hfa_indicators WHERE indicator_id = ${indicatorId}
    ON CONFLICT (indicator_id) DO UPDATE SET
      state = EXCLUDED.state,
      confidence = EXCLUDED.confidence,
      note = EXCLUDED.note,
      before_edit = EXCLUDED.before_edit,
      indicator_updated_at = EXCLUDED.indicator_updated_at,
      updated_at = CURRENT_TIMESTAMP
  `;
}

async function reviews(db: Sql) {
  const res = await getHfaIndicatorReviews(db);
  if (!res.success) throw new Error(res.err);
  return res.data;
}

async function storedIds(db: Sql): Promise<string[]> {
  return (await db<{ indicator_id: string }[]>`
    SELECT indicator_id FROM hfa_indicator_reviews ORDER BY indicator_id
  `).map((r) => r.indicator_id);
}

Deno.test("HFA indicator reviews", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R1', '202401', 0), ('R2', '202501', 1)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_groups (id, label) VALUES ('vg', 'Area')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_items (id, group_id, label)
      VALUES ('urban', 'vg', 'Urban')
    `;
    await db`
      INSERT INTO hfa_indicators (indicator_id, type, aggregation, variant_group_id)
      VALUES ('ind001', 'binary', 'avg', NULL), ('ind002', 'binary', 'avg', 'vg'),
        ('ind003', 'binary', 'avg', NULL), ('ind004', 'binary', 'avg', NULL),
        ('ind005', 'binary', 'avg', NULL)
    `;
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code)
      VALUES ('ind001', 'R1', 'wat_01 == 1'), ('ind002', 'R2', 'wat_01 == 1'),
        ('ind003', 'R1', ${" \n"}), ('ind003', 'R2', 'wat_01 == 1')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
      VALUES ('ind002', 'R1', 'urban', 'wat_02 == 1')
    `;

    await t.step(
      "a new table holds no rows, so every indicator needs AI verification",
      async () => {
        assertEquals(await reviews(db), []);
      },
    );

    await t.step(
      "the read returns current rows, each before snapshot parsed",
      async () => {
        await writeReview(db, "ind001", {
          state: "needs_human_verification",
          confidence: "check_closely",
          note: "Changed the code.",
          before: { kind: "created" },
        });
        await writeReview(db, "ind002", {
          state: "needs_human_verification",
          confidence: "quick_check",
          note: "Changed the label.",
          before: EDITED,
        });
        await writeReview(db, "ind003", {
          state: "needs_human_verification",
          confidence: "quick_check",
          note: "Right as it is.",
        });
        await writeReview(db, "ind004", { state: "verified" });
        assertEquals(await reviews(db), [
          {
            indicatorId: "ind001",
            state: "needs_human_verification",
            confidence: "check_closely",
            note: "Changed the code.",
            before: { kind: "created" },
          },
          {
            indicatorId: "ind002",
            state: "needs_human_verification",
            confidence: "quick_check",
            note: "Changed the label.",
            before: EDITED,
          },
          {
            indicatorId: "ind003",
            state: "needs_human_verification",
            confidence: "quick_check",
            note: "Right as it is.",
            before: null,
          },
          { indicatorId: "ind004", state: "verified" },
        ]);
      },
    );

    await t.step(
      "the read ignores a row whose indicator was written since, and a later row replaces it",
      async () => {
        const written = await updateHfaIndicator(db, indicator("ind004"));
        assertEquals(written.success, true);
        assertEquals(
          (await reviews(db)).map((r) => r.indicatorId),
          ["ind001", "ind002", "ind003"],
        );
        assertEquals(await storedIds(db), [
          "ind001",
          "ind002",
          "ind003",
          "ind004",
        ]);
        await writeReview(db, "ind004", { state: "verified" });
        assertEquals(
          (await reviews(db)).map((r) => r.indicatorId),
          ["ind001", "ind002", "ind003", "ind004"],
        );
      },
    );

    await t.step(
      "the CHECKs refuse a verified row with a note and a needs human verification row without a confidence",
      async () => {
        await writeReview(db, "ind005", { state: "verified" });
        await assertRejects(
          () => writeReview(db, "ind005", { state: "verified", note: "Fine." }),
          Error,
          "hfa_indicator_reviews_fields_check",
        );
        await assertRejects(
          () =>
            writeReview(db, "ind005", {
              state: "needs_human_verification",
              confidence: null,
              note: "Changed the code.",
            }),
          Error,
          "hfa_indicator_reviews_fields_check",
        );
        await assertRejects(
          () =>
            db`
            UPDATE hfa_indicator_reviews SET before_edit = '{"kind":"created"}'
            WHERE indicator_id = 'ind005'
          `,
          Error,
          "hfa_indicator_reviews_fields_check",
        );
        assertEquals((await reviews(db)).at(-1), {
          indicatorId: "ind005",
          state: "verified",
        });
      },
    );

    await t.step("a row goes with its indicator's delete", async () => {
      const deleted = await deleteHfaIndicators(db, ["ind005"]);
      assertEquals(deleted.success, true);
      assertEquals(await storedIds(db), [
        "ind001",
        "ind002",
        "ind003",
        "ind004",
      ]);
    });

    await t.step(
      "the reset deletes the rows of the indicators with main or variant code in the time point and keeps the others, a blank code row included",
      async () => {
        await db.begin((sql) =>
          resetHfaIndicatorReviewsForTimePoint(sql, "R1")
        );
        assertEquals(await storedIds(db), ["ind003", "ind004"]);
      },
    );

    await t.step(
      "the stamp moves on an insert, an update, a delete, and an update that stays below the table's latest updated_at",
      async () => {
        const first = await getHfaIndicatorReviewsVersion(db);
        assertEquals(await getHfaIndicatorReviewsVersion(db), first);
        await writeReview(db, "ind001", { state: "verified" });
        const inserted = await getHfaIndicatorReviewsVersion(db);
        assertNotEquals(inserted, first);
        await writeReview(db, "ind003", { state: "verified" });
        const updated = await getHfaIndicatorReviewsVersion(db);
        assertNotEquals(updated, inserted);
        await db`DELETE FROM hfa_indicator_reviews WHERE indicator_id = 'ind004'`;
        const deleted = await getHfaIndicatorReviewsVersion(db);
        assertNotEquals(deleted, updated);
        await db`
          UPDATE hfa_indicator_reviews
          SET updated_at = updated_at + interval '1 microsecond'
          WHERE indicator_id = 'ind001'
        `;
        assertNotEquals(await getHfaIndicatorReviewsVersion(db), deleted);
      },
    );

    await t.step(
      "the boot sweep passes stored before snapshots and refuses one that does not validate",
      async () => {
        assertEquals(
          await db.begin((sql) => migrateHfaIndicatorReviews(sql)),
          { rowsChecked: 0, rowsTransformed: 0 },
        );
        await writeReview(db, "ind002", {
          state: "needs_human_verification",
          confidence: "quick_check",
          note: "Changed the label.",
          before: EDITED,
        });
        assertEquals(
          await db.begin((sql) => migrateHfaIndicatorReviews(sql)),
          { rowsChecked: 1, rowsTransformed: 0 },
        );
        await db`
        UPDATE hfa_indicator_reviews SET before_edit = '{"kind":"edited"}'
        WHERE indicator_id = 'ind002'
      `;
        await assertRejects(
          () => db.begin((sql) => migrateHfaIndicatorReviews(sql)),
          Error,
          "indicator ind002 has a before_edit that does not validate",
        );
      },
    );
  });
});

// The basis a writer that reads the indicator now names, read through the
// reads the routes serve.
async function basisOf(db: Sql, indicatorId: string): Promise<string> {
  const [indicators, code, variantCode] = await Promise.all([
    getHfaIndicators(db),
    getHfaIndicatorCode(db, indicatorId),
    getHfaIndicatorVariantCode(db, indicatorId),
  ]);
  if (!indicators.success) throw new Error(indicators.err);
  if (!code.success) throw new Error(code.err);
  if (!variantCode.success) throw new Error(variantCode.err);
  const indicator = indicators.data.find((i) => i.indicatorId === indicatorId);
  if (indicator === undefined) throw new Error(`No ${indicatorId}`);
  return hfaIndicatorBasis(indicator, code.data, variantCode.data);
}

// Each entry made against its indicator as stored now.
async function save(
  db: Sql,
  entries: Omit<HfaIndicatorReviewedEntry, "basis">[],
) {
  const res = await saveHfaIndicatorsBatch(
    db,
    await Promise.all(
      entries.map(async (e) => ({
        ...e,
        basis: await basisOf(db, e.indicatorId),
      })),
    ),
  );
  if (!res.success) throw new Error(res.err);
}

async function updatedAt(db: Sql, indicatorId: string): Promise<string> {
  const [row] = await db<{ updated_at: string }[]>`
    SELECT updated_at::text AS updated_at FROM hfa_indicators
    WHERE indicator_id = ${indicatorId}
  `;
  return row.updated_at;
}

async function definitionOf(db: Sql, indicatorId: string): Promise<string> {
  const [row] = await db<{ definition: string }[]>`
    SELECT definition FROM hfa_indicators WHERE indicator_id = ${indicatorId}
  `;
  return row.definition;
}

Deno.test("the AI's writes put each indicator they write at needs human verification", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R1', '202401', 0), ('R2', '202501', 1)
    `;
    await db`
      INSERT INTO hfa_indicators (indicator_id, type, aggregation, short_label, definition)
      VALUES ('ind001', 'binary', 'avg', 'Water', 'Facilities with water'),
        ('ind002', 'binary', 'avg', '', 'Facilities with power')
    `;
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
      VALUES ('ind001', 'R1', 'wat_01 == 1', 'open == 1'),
        ('ind002', 'R1', 'pow_01 == 1', NULL)
    `;
    const asStored: HfaIndicatorReviewBefore = {
      kind: "edited",
      indicator: {
        categoryId: null,
        subCategoryId: null,
        serviceCategoryIds: [],
        shortLabel: "Water",
        definition: "Facilities with water",
        type: "binary",
        aggregation: "avg",
        variantGroupId: null,
      },
      code: [{ timePoint: "R1", code: "wat_01 == 1", filterCode: "open == 1" }],
      variantCode: [],
    };

    await t.step(
      "an entry with an edit writes the indicator and a current needs human verification row, whose before snapshot is the indicator as it was",
      async () => {
        await save(db, [{
          indicatorId: "ind001",
          confidence: "check_closely",
          note: "Changed the long label.",
          edit: {
            indicator: {
              ...indicator("ind001"),
              definition: "Facilities with piped water",
            },
            code: [{ timePoint: "R1", code: "WAT_02 == 1" }],
          },
        }]);
        assertEquals(
          await definitionOf(db, "ind001"),
          "Facilities with piped water",
        );
        assertEquals(await reviews(db), [{
          indicatorId: "ind001",
          state: "needs_human_verification",
          confidence: "check_closely",
          note: "Changed the long label.",
          before: asStored,
        }]);
      },
    );

    await t.step(
      "a second edit keeps the first before snapshot and takes the new confidence and note",
      async () => {
        await save(db, [{
          indicatorId: "ind001",
          confidence: "quick_check",
          note: "Changed the long label again.",
          edit: {
            indicator: {
              ...indicator("ind001"),
              definition: "Facilities with tap water",
            },
          },
        }]);
        assertEquals(await reviews(db), [{
          indicatorId: "ind001",
          state: "needs_human_verification",
          confidence: "quick_check",
          note: "Changed the long label again.",
          before: asStored,
        }]);
      },
    );

    await t.step(
      "an entry without an edit moves no updated_at, keeps a current row's before snapshot, and stores none of its own",
      async () => {
        const ind001 = await updatedAt(db, "ind001");
        const ind002 = await updatedAt(db, "ind002");
        await save(db, [
          {
            indicatorId: "ind001",
            confidence: "quick_check",
            note: "Right as the last review left it.",
          },
          {
            indicatorId: "ind002",
            confidence: "quick_check",
            note: "Right as it is.",
          },
        ]);
        assertEquals(await updatedAt(db, "ind001"), ind001);
        assertEquals(await updatedAt(db, "ind002"), ind002);
        assertEquals(await reviews(db), [
          {
            indicatorId: "ind001",
            state: "needs_human_verification",
            confidence: "quick_check",
            note: "Right as the last review left it.",
            before: asStored,
          },
          {
            indicatorId: "ind002",
            state: "needs_human_verification",
            confidence: "quick_check",
            note: "Right as it is.",
            before: null,
          },
        ]);
      },
    );

    await t.step(
      "the editor's save writes no row, so its indicator needs AI verification, and the next AI edit snapshots the indicator as the editor saved it",
      async () => {
        const saved = await saveHfaIndicatorFull(
          db,
          { ...indicator("ind002"), definition: "Facilities with mains power" },
          [{ timePoint: "R1", code: "pow_02 == 1" }],
          [],
          false,
        );
        assertEquals(saved.success, true);
        assertEquals((await reviews(db)).map((r) => r.indicatorId), [
          "ind001",
        ]);
        await save(db, [{
          indicatorId: "ind002",
          confidence: "check_closely",
          note: "Changed the code.",
          edit: {
            indicator: indicator("ind002"),
            code: [{ timePoint: "R1", code: "pow_03 == 1" }],
          },
        }]);
        assertEquals((await reviews(db)).at(-1), {
          indicatorId: "ind002",
          state: "needs_human_verification",
          confidence: "check_closely",
          note: "Changed the code.",
          before: {
            kind: "edited",
            indicator: {
              categoryId: null,
              subCategoryId: null,
              serviceCategoryIds: [],
              shortLabel: "Edited",
              definition: "Facilities with mains power",
              type: "binary",
              aggregation: "avg",
              variantGroupId: null,
            },
            code: [{ timePoint: "R1", code: "pow_02 == 1" }],
            variantCode: [],
          },
        });
      },
    );

    await t.step(
      "an id no indicator has refuses the batch, and nothing is applied",
      async () => {
        const res = await saveHfaIndicatorsBatch(db, [
          {
            indicatorId: "ind001",
            confidence: "quick_check",
            note: "Changed the long label.",
            basis: await basisOf(db, "ind001"),
            edit: {
              indicator: { ...indicator("ind001"), definition: "Changed" },
            },
          },
          {
            indicatorId: "nope",
            confidence: "quick_check",
            note: "Fine.",
            basis: "",
          },
        ]);
        assert(!res.success && res.err.includes("nope"));
        assertEquals(
          await definitionOf(db, "ind001"),
          "Facilities with tap water",
        );
      },
    );

    await t.step(
      "a create writes a created row for each indicator it creates, and none for an id another save took",
      async () => {
        const before = await reviews(db);
        const res = await batchUploadHfaIndicators(
          db,
          [indicator("ind003"), indicator("ind001")],
          [{ indicatorId: "ind003", timePoint: "R1", code: "gen_01 == 1" }],
          [],
          [
            {
              indicatorId: "ind003",
              confidence: "check_closely",
              note: "Added for the generator question.",
            },
            {
              indicatorId: "ind001",
              confidence: "check_closely",
              note: "Added again.",
            },
          ],
        );
        assertEquals(
          res.success ? res.data.createdIndicatorIds : res.err,
          ["ind003"],
        );
        assertEquals(await reviews(db), [...before, {
          indicatorId: "ind003",
          state: "needs_human_verification",
          confidence: "check_closely",
          note: "Added for the generator question.",
          before: { kind: "created" },
        }]);
      },
    );

    await t.step(
      "an entry whose indicator changed after its basis was read refuses the batch and applies nothing, a change that moves no updated_at included",
      async () => {
        const refused = async (indicatorId: string, basis: string) => {
          const res = await saveHfaIndicatorsBatch(db, [{
            indicatorId,
            confidence: "quick_check",
            note: "Changed the long label.",
            basis,
            edit: {
              indicator: { ...indicator(indicatorId), definition: "Stale" },
            },
          }]);
          assert(!res.success && res.err.includes(indicatorId));
        };
        const rows = await reviews(db);

        const saved = await basisOf(db, "ind002");
        const written = await saveHfaIndicatorFull(
          db,
          { ...indicator("ind002"), definition: "Facilities with solar power" },
          [{ timePoint: "R1", code: "pow_02 == 1" }],
          [],
          false,
        );
        assertEquals(written.success, true);
        await refused("ind002", saved);
        assertEquals(
          await definitionOf(db, "ind002"),
          "Facilities with solar power",
        );

        const carried = await basisOf(db, "ind001");
        const stamp = await updatedAt(db, "ind001");
        await db`
          INSERT INTO hfa_indicator_code (indicator_id, time_point, code)
          VALUES ('ind001', 'R2', 'wat_02 == 1')
        `;
        await refused("ind001", carried);
        assertEquals(await updatedAt(db, "ind001"), stamp);
        assertEquals(
          await definitionOf(db, "ind001"),
          "Facilities with tap water",
        );
        assertEquals(
          await reviews(db),
          rows.filter((r) => r.indicatorId !== "ind002"),
        );
      },
    );
  });
});

function dataOf<T>(res: APIResponseWithData<T>): T {
  if (!res.success) throw new Error(res.err);
  return res.data;
}

// The state update_hfa_indicators checks against, read fresh through the
// reads its routes serve.
async function writeStateOf(db: Sql): Promise<WriteState> {
  const [
    indicators,
    categories,
    subCategories,
    serviceCategories,
    variantGroups,
    variantItems,
    code,
    variantCode,
    dictionary,
  ] = await Promise.all([
    getHfaIndicators(db),
    getHfaIndicatorCategories(db),
    getHfaIndicatorSubCategories(db),
    getHfaIndicatorServiceCategories(db),
    getHfaIndicatorVariantGroups(db),
    getHfaIndicatorVariantItems(db),
    getAllHfaIndicatorCode(db),
    getAllHfaIndicatorVariantCode(db),
    getHfaDictionaryForValidation(db),
  ]);
  return {
    indicators: dataOf(indicators),
    taxonomy: {
      categories: dataOf(categories),
      subCategories: dataOf(subCategories),
      serviceCategories: dataOf(serviceCategories),
      variantGroups: dataOf(variantGroups),
      variantItems: dataOf(variantItems),
    },
    code,
    variantCode,
    dictionary: dataOf(dictionary),
  };
}

Deno.test("the copilot's update and create results print each indicator's basis as the save stores it", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R1', '202401', 0), ('R2', '202501', 1)
    `;
    await db`
      INSERT INTO hfa_variables (time_point, variable_id, variable_label, variable_type)
      VALUES ('R1', 'wat_01', 'Has water', 'select_one'),
        ('R1', 'pow_01', 'Has power', 'select_one'),
        ('R2', 'wat_01', 'Has water', 'select_one'),
        ('R2', 'pow_01', 'Has power', 'select_one')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_groups (id, label)
      VALUES ('vg', 'Area'), ('vg_mode', 'Delivery mode')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_items (id, group_id, label)
      VALUES ('urban', 'vg', 'Urban'), ('campaign', 'vg_mode', 'Campaign')
    `;
    await db`
      INSERT INTO hfa_indicators (indicator_id, type, aggregation, short_label, definition, variant_group_id)
      VALUES ('ind001', 'binary', 'avg', 'Water', 'Facilities with water', 'vg'),
        ('ind002', 'binary', 'avg', 'Power', 'Facilities with power', NULL),
        ('ind003', 'binary', 'avg', '', 'Facilities with both', NULL),
        ('ind004', 'binary', 'avg', '', 'Facilities with water, again', NULL)
    `;
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
      VALUES ('ind001', 'R1', 'wat_01 == 1', NULL),
        ('ind002', 'R1', 'pow_01 == 1', 'wat_01 == 1'),
        ('ind002', 'R2', 'pow_01 == 1', NULL),
        ('ind003', 'R1', 'wat_01 == 1 AND pow_01 == 1', NULL),
        ('ind004', 'R1', 'wat_01 == 1', NULL)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
      VALUES ('ind001', 'R1', 'urban', 'wat_01 == 2')
    `;

    await t.step(
      "an update leaves each indicator at the basis its result printed: a group change naming no variant code, a cleared round, an edit naming no main code, and an entry recorded right as is",
      async () => {
        const ids = ["ind001", "ind002", "ind003", "ind004"];
        const before = await Promise.all(ids.map((id) => basisOf(db, id)));
        const review = { confidence: "quick_check" as const, note: "Checked." };
        const check = checkHfaIndicatorUpdates(
          [
            { indicatorId: "ind001", variantGroupId: "vg_mode" },
            { indicatorId: "ind002", code: [{ timePoint: "R2", code: "" }] },
            { indicatorId: "ind003", definition: "Facilities with both, open" },
            { indicatorId: "ind004" },
          ].map((u, i) => ({ ...u, ...review, basis: before[i] })),
          await writeStateOf(db),
        );
        const res = await saveHfaIndicatorsBatch(
          db,
          hfaUpdateSaveEntries(check),
        );
        if (!res.success) throw new Error(res.err);
        assertEquals(
          dataOf(await getHfaIndicatorVariantCode(db, "ind001")),
          [],
        );
        assertEquals(
          dataOf(await getHfaIndicatorCode(db, "ind002")).map((c) =>
            c.timePoint
          ),
          ["R1"],
        );
        const printed = formatHfaUpdateResult(check).split("\n").flatMap(
          (line) => {
            const m =
              /^(ind\d{3}): (edited|recorded right as is) \(basis ([0-9a-f]{12})\)$/
                .exec(line);
            return m === null ? [] : [{ id: m[1], what: m[2], basis: m[3] }];
          },
        );
        assertEquals(printed.map((p) => `${p.id} ${p.what}`), [
          "ind001 edited",
          "ind002 edited",
          "ind003 edited",
          "ind004 recorded right as is",
        ]);
        for (const [i, p] of printed.entries()) {
          assertEquals(p.basis, await basisOf(db, p.id), p.id);
          if (p.what === "edited") assertNotEquals(p.basis, before[i], p.id);
          else assertEquals(p.basis, before[i], p.id);
        }
      },
    );

    await t.step(
      "a create leaves each indicator it creates at the basis of what it sent",
      async () => {
        const sent = {
          indicators: [
            { ...indicator("ind010"), variantGroupId: "vg" },
            indicator("ind011"),
          ],
          code: [
            {
              indicatorId: "ind010",
              timePoint: "R1",
              code: "wat_01 == 1",
              filterCode: "pow_01 == 1",
            },
            { indicatorId: "ind010", timePoint: "R2", code: "" },
            {
              indicatorId: "ind011",
              timePoint: "R1",
              code: "pow_01 == 1",
              filterCode: "",
            },
          ],
          variantCode: [{
            indicatorId: "ind010",
            timePoint: "R1",
            itemId: "urban",
            code: "wat_01 == 2",
          }],
        };
        const res = await batchUploadHfaIndicators(
          db,
          sent.indicators,
          sent.code,
          sent.variantCode,
          sent.indicators.map((i) => ({
            indicatorId: i.indicatorId,
            confidence: "check_closely",
            note: "Added.",
          })),
        );
        assertEquals(dataOf(res).createdIndicatorIds, ["ind010", "ind011"]);
        for (const ind of sent.indicators) {
          const id = ind.indicatorId;
          assertEquals(
            await basisOf(db, id),
            hfaIndicatorBasis(
              ind,
              sent.code.filter((c) => c.indicatorId === id),
              sent.variantCode.filter((c) => c.indicatorId === id),
            ),
            id,
          );
        }
      },
    );
  });
});

async function storedRow(db: Sql, indicatorId: string) {
  const [row] = await db<
    {
      state: string;
      confidence: string | null;
      note: string | null;
      before_edit: string | null;
    }[]
  >`
    SELECT state, confidence, note, before_edit FROM hfa_indicator_reviews
    WHERE indicator_id = ${indicatorId}
  `;
  return row;
}

const VERIFIED_ROW = {
  state: "verified",
  confidence: null,
  note: null,
  before_edit: null,
};

Deno.test("a person's verification puts the indicator at verified", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R1', '202401', 0), ('R2', '202501', 1)
    `;
    await db`
      INSERT INTO hfa_indicators (indicator_id, type, aggregation, definition)
      VALUES ('ind001', 'binary', 'avg', 'Facilities with water'),
        ('ind002', 'binary', 'avg', 'Facilities with power')
    `;
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code)
      VALUES ('ind001', 'R1', 'wat_01 == 1'), ('ind002', 'R1', 'pow_01 == 1')
    `;

    await t.step(
      "a verify replaces a needs human verification row with a current verified row with no note or before snapshot, and moves no updated_at",
      async () => {
        await writeReview(db, "ind001", {
          state: "needs_human_verification",
          confidence: "check_closely",
          note: "Changed the code.",
          before: EDITED,
        });
        const stamp = await updatedAt(db, "ind001");
        const res = await verifyHfaIndicator(
          db,
          "ind001",
          await basisOf(db, "ind001"),
        );
        assertEquals(res.success, true);
        assertEquals(await updatedAt(db, "ind001"), stamp);
        assertEquals(await reviews(db), [
          { indicatorId: "ind001", state: "verified" },
        ]);
        assertEquals(await storedRow(db, "ind001"), VERIFIED_ROW);
      },
    );

    await t.step(
      "a verify refuses an id no indicator has and writes nothing",
      async () => {
        const res = await verifyHfaIndicator(db, "nope", "");
        assert(!res.success && res.err.includes("nope"));
        assertEquals(await storedIds(db), ["ind001"]);
      },
    );

    await t.step(
      "a verify of the version the person saw is refused once the AI has edited the indicator since, and leaves the AI's row",
      async () => {
        const seen = await basisOf(db, "ind001");
        await save(db, [{
          indicatorId: "ind001",
          confidence: "check_closely",
          note: "Changed the long label.",
          edit: {
            indicator: {
              ...indicator("ind001"),
              definition: "Facilities with piped water",
            },
          },
        }]);
        const res = await verifyHfaIndicator(db, "ind001", seen);
        assert(!res.success);
        assertEquals((await reviews(db)).map((r) => r.state), [
          "needs_human_verification",
        ]);
        const fresh = await verifyHfaIndicator(
          db,
          "ind001",
          await basisOf(db, "ind001"),
        );
        assertEquals(fresh.success, true);
        assertEquals(await reviews(db), [
          { indicatorId: "ind001", state: "verified" },
        ]);
      },
    );

    await t.step(
      "a save with verify writes the indicator, then a current verified row at its new updated_at",
      async () => {
        await writeReview(db, "ind002", {
          state: "needs_human_verification",
          confidence: "quick_check",
          note: "Right as it is.",
        });
        const stamp = await updatedAt(db, "ind002");
        const saved = await saveHfaIndicatorFull(
          db,
          { ...indicator("ind002"), definition: "Facilities with mains power" },
          [{ timePoint: "R1", code: "pow_02 == 1" }],
          [],
          true,
        );
        assertEquals(saved.success, true);
        assertNotEquals(await updatedAt(db, "ind002"), stamp);
        assertEquals(
          await definitionOf(db, "ind002"),
          "Facilities with mains power",
        );
        assertEquals(await reviews(db), [
          { indicatorId: "ind001", state: "verified" },
          { indicatorId: "ind002", state: "verified" },
        ]);
        assertEquals(await storedRow(db, "ind002"), VERIFIED_ROW);
      },
    );

    await t.step(
      "a save without verify leaves the indicator with no current row, and a verify naming what the editor sent then passes",
      async () => {
        const sent = {
          indicator: {
            ...indicator("ind002"),
            definition: "Facilities with any power",
          },
          code: [
            { timePoint: "R1", code: "pow_03 == 1", filterCode: undefined },
            { timePoint: "R2", code: "", filterCode: undefined },
          ],
        };
        const saved = await saveHfaIndicatorFull(
          db,
          sent.indicator,
          sent.code,
          [],
          false,
        );
        assertEquals(saved.success, true);
        assertEquals(await reviews(db), [
          { indicatorId: "ind001", state: "verified" },
        ]);
        const res = await verifyHfaIndicator(
          db,
          "ind002",
          hfaIndicatorBasis(sent.indicator, sent.code, []),
        );
        assertEquals(res.success, true);
        assertEquals(await reviews(db), [
          { indicatorId: "ind001", state: "verified" },
          { indicatorId: "ind002", state: "verified" },
        ]);
      },
    );
  });
});

// Whether `pending` comes to wait on a lock before it answers, read on the
// connection `sql` holds. The deadline keeps a verify that neither waits nor
// answers from hanging the run.
async function waitsOnLock(
  sql: TransactionSql,
  pending: Promise<unknown>,
): Promise<boolean> {
  let answered = false;
  const done = () => {
    answered = true;
  };
  pending.then(done, done);
  const deadline = Date.now() + 10_000;
  while (!answered && Date.now() < deadline) {
    const [{ waiting }] = await sql<{ waiting: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database()
          AND pid <> pg_backend_pid()
          AND wait_event_type = 'Lock'
      ) AS waiting
    `;
    if (waiting) return true;
  }
  return false;
}

// A person's verify of the indicator as it is now, sent while another
// transaction holds `change` uncommitted. That transaction commits once the
// verify waits on it or has answered.
async function verifyDuring(
  db: Sql,
  indicatorId: string,
  change: (sql: TransactionSql) => Promise<unknown>,
): Promise<{ waited: boolean; res: APIResponseNoData }> {
  const basis = await basisOf(db, indicatorId);
  const { waited, verifying } = await db.begin(async (sql) => {
    await change(sql);
    const verifying = verifyHfaIndicator(db, indicatorId, basis);
    return { waited: await waitsOnLock(sql, verifying), verifying };
  });
  return { waited, res: await verifying };
}

Deno.test("a person's verify waits for a change another transaction holds on the indicator's code, then refuses the version it saw", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R1', '202401', 0), ('R2', '202501', 1), ('R3', '202601', 2)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_groups (id, label) VALUES ('vg', 'Area')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_items (id, group_id, label)
      VALUES ('urban', 'vg', 'Urban')
    `;
    await db`
      INSERT INTO hfa_indicators (indicator_id, type, aggregation, variant_group_id)
      VALUES ('ind001', 'binary', 'avg', NULL), ('ind002', 'binary', 'avg', NULL),
        ('ind003', 'binary', 'avg', 'vg')
    `;
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code)
      VALUES ('ind001', 'R1', 'wat_01 == 1'), ('ind002', 'R3', 'pow_01 == 1'),
        ('ind003', 'R1', 'gen_01 == 1')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
      VALUES ('ind003', 'R1', 'urban', 'gen_02 == 1')
    `;
    const refusedAfterWaiting = async (
      indicatorId: string,
      change: (sql: TransactionSql) => Promise<unknown>,
    ) => {
      const { waited, res } = await verifyDuring(db, indicatorId, change);
      assert(waited);
      assert(!res.success);
      assert(!(await storedIds(db)).includes(indicatorId));
    };

    await t.step(
      "a code row carried forward into the indicator, whose foreign-key check the lock an UPDATE takes does not hold back",
      async () => {
        await refusedAfterWaiting("ind001", (sql) =>
          sql`
            INSERT INTO hfa_indicator_code (indicator_id, time_point, code)
            VALUES ('ind001', 'R2', 'wat_01 == 1')
          `);
      },
    );

    await t.step(
      "a time point's rename, which reaches the indicator's code rows and not its row",
      async () => {
        await refusedAfterWaiting(
          "ind002",
          (sql) =>
            sql`UPDATE hfa_time_points SET label = 'R3b' WHERE label = 'R3'`,
        );
      },
    );

    await t.step(
      "a variant item's id change, which reaches the indicator's variant code rows alone",
      async () => {
        await refusedAfterWaiting("ind003", (sql) =>
          sql`
            UPDATE hfa_indicator_variant_items SET id = 'town' WHERE id = 'urban'
          `);
      },
    );
  });
});
