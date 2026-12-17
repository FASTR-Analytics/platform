// The four writes that store HFA code from a request store each snippet with
// its names lowercased and its quoted text as written, on a throwaway database
// built from _main_database.sql on the dev postgres, dropped afterwards.
//
//   deno task test:files server/tests/hfa_code_fold_write_test.ts

import { assertEquals } from "@std/assert";
import {
  type HfaIndicator,
  hfaIndicatorBasis,
  type HfaIndicatorCode,
  type HfaIndicatorVariantCode,
  type HfaWorkbookImport,
} from "lib";
import type { Sql } from "postgres";
import {
  batchUploadHfaIndicators,
  importHfaIndicatorsWorkbook,
  saveHfaIndicatorFull,
  saveHfaIndicatorsBatch,
} from "../db/instance/hfa_indicators.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "hfa_code_fold_write_test_";

type IndicatorRow = HfaWorkbookImport["indicators"][number];

const indicatorRow = (indicatorId: string): IndicatorRow => ({
  indicatorId,
  categoryId: null,
  subCategoryId: null,
  serviceCategoryIds: [],
  shortLabel: "",
  definition: indicatorId,
  type: "binary",
  aggregation: "avg",
  variantGroupId: "vg",
});

const indicator = (indicatorId: string): HfaIndicator => ({
  ...indicatorRow(indicatorId),
  sortOrder: 0,
});

// Each write, given one indicator's main and variant code, returns its
// refusal, or nothing when it stored the code.
type CodeWrite = (
  db: Sql,
  indicatorId: string,
  code: HfaIndicatorCode[],
  variantCode: HfaIndicatorVariantCode[],
) => Promise<string | undefined>;

// Stored as indicator(indicatorId) holds it, so that is the basis of an edit.
async function insertIndicator(db: Sql, indicatorId: string): Promise<void> {
  await db`
    INSERT INTO hfa_indicators (indicator_id, type, aggregation, variant_group_id, definition)
    VALUES (${indicatorId}, 'binary', 'avg', 'vg', ${indicatorId})
  `;
}

const WRITES: [string, CodeWrite][] = [
  ["saveHfaIndicatorFull", async (db, indicatorId, code, variantCode) => {
    await insertIndicator(db, indicatorId);
    const res = await saveHfaIndicatorFull(
      db,
      indicator(indicatorId),
      code,
      variantCode,
      false,
    );
    return res.success ? undefined : res.err;
  }],
  ["saveHfaIndicatorsBatch", async (db, indicatorId, code, variantCode) => {
    await insertIndicator(db, indicatorId);
    const res = await saveHfaIndicatorsBatch(db, [{
      indicatorId,
      confidence: "quick_check",
      note: "Changed the code.",
      basis: hfaIndicatorBasis(indicator(indicatorId), [], []),
      edit: { indicator: indicator(indicatorId), code, variantCode },
    }]);
    return res.success ? undefined : res.err;
  }],
  ["batchUploadHfaIndicators", async (db, indicatorId, code, variantCode) => {
    const res = await batchUploadHfaIndicators(
      db,
      [indicator(indicatorId)],
      code,
      variantCode,
      [{ indicatorId, confidence: "quick_check", note: "Created." }],
    );
    return res.success ? undefined : res.err;
  }],
  [
    "importHfaIndicatorsWorkbook",
    async (db, indicatorId, code, variantCode) => {
      const res = await importHfaIndicatorsWorkbook(db, {
        categories: [],
        subCategories: [],
        serviceCategories: [],
        variantGroups: [],
        variantItems: [],
        indicators: [indicatorRow(indicatorId)],
        code,
        variantCode,
        replaceAll: false,
      });
      return res.success ? undefined : res.err;
    },
  ],
];

async function storedCode(db: Sql, indicatorId: string) {
  const main = await db<{ code: string; filter_code: string | null }[]>`
    SELECT code, filter_code FROM hfa_indicator_code
    WHERE indicator_id = ${indicatorId}
  `;
  const variant = await db<{ item_id: string; code: string }[]>`
    SELECT item_id, code FROM hfa_indicator_variant_code
    WHERE indicator_id = ${indicatorId}
  `;
  return { main: [...main], variant: [...variant] };
}

Deno.test("every write of HFA code stores its names lowercased", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await db`
      INSERT INTO hfa_time_points (label, period_id, sort_order)
      VALUES ('R1', '202401', 0)
    `;
    await db`
      INSERT INTO hfa_indicator_variant_groups (id, label) VALUES ('vg', 'Area')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_items (id, group_id, label)
      VALUES ('urban', 'vg', 'Urban')
    `;

    for (const [i, [name, write]] of WRITES.entries()) {
      const stored = `ind10${i}`;
      await t.step(
        `${name}: main, filter and variant code stored folded, quoted text as written`,
        async () => {
          const refusal = await write(db, stored, [{
            indicatorId: stored,
            timePoint: "R1",
            code: `Q1 == "Yes" AND [SH_03] IN ("A", "b")`,
            filterCode: `FAC_Type != "Hospital"`,
          }], [{
            indicatorId: stored,
            timePoint: "R1",
            itemId: "urban",
            code: `[Q2_A] == 1 OR Q3 == "X"`,
          }]);
          assertEquals(refusal, undefined);
          assertEquals(await storedCode(db, stored), {
            main: [{
              code: `q1 == "Yes" AND [sh_03] IN ("A", "b")`,
              filter_code: `fac_type != "Hospital"`,
            }],
            variant: [{ item_id: "urban", code: `[q2_a] == 1 OR q3 == "X"` }],
          });
        },
      );

      const refused = `ind20${i}`;
      await t.step(
        `${name}: a snippet that does not parse is refused as before`,
        async () => {
          const refusal = await write(db, refused, [{
            indicatorId: refused,
            timePoint: "R1",
            code: "ABS(Q1) > 1",
            filterCode: `Q1 + "A" == 1`,
          }], [{
            indicatorId: refused,
            timePoint: "R1",
            itemId: "urban",
            code: `Q2_A == "Yes`,
          }]);
          assertEquals(
            refusal,
            [
              "3 code snippet(s) refused:",
              `${refused}, time point "R1", code: 'abs' is a function, and functions are not part of indicator code`,
              `${refused}, time point "R1", filter code: The text "A" can only be compared, with == != < > <= >= or IN`,
              `${refused}, time point "R1", variant urban: The quote at character 9 is never closed`,
            ].join("\n"),
          );
          assertEquals(await storedCode(db, refused), {
            main: [],
            variant: [],
          });
        },
      );
    }
  });
});
