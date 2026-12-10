// Migration 232 on a throwaway database built from _main_database.sql on the
// dev postgres (the .env the test task loads), dropped afterwards: capitalised
// variable ids are lowercased through the cascade, every snippet is folded
// with its quoted text kept, `updated_at` moves for exactly the indicators
// whose code changed, a held import with a capitalised staged id is
// cancelled, each refusal names its round and ids and writes nothing, and a
// second run changes nothing. The refusals are also driven through the pure
// plan, one at a time.
//
//   deno test -A --env-file server/tests/hfa_lowercase_ids_migration_test.ts

import { assert, assertEquals, assertRejects } from "@std/assert";
import type { Sql } from "postgres";
import {
  hfaLowercaseIds,
  type HfaLowercaseIdsReads,
  planHfaLowercaseIds,
} from "../db/migrations/instance/232_hfa_lowercase_ids.ts";
import { hfaStagingTableNames } from "../worker_routines/import_hfa_data_csv/stage_csv.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "hfa_lowercase_ids_test_";
const LONG_AGO = "2020-01-01T00:00:00Z";

async function migrate(db: Sql): Promise<string[]> {
  const logs: string[] = [];
  const log = console.log;
  console.log = (...args: unknown[]) => logs.push(args.join(" "));
  try {
    await db.begin((tx) => hfaLowercaseIds(tx));
  } finally {
    console.log = log;
  }
  return logs;
}

async function seed(db: Sql): Promise<void> {
  await db`
    INSERT INTO hfa_time_points (label, period_id, sort_order)
    VALUES ('r1', '202401', 1), ('r2', '202501', 2)
  `;
  await db`INSERT INTO admin_areas_hfa_1 (admin_area_1) VALUES ('a1')`;
  await db`
    INSERT INTO admin_areas_hfa_2 (admin_area_2, admin_area_1) VALUES ('a2', 'a1')
  `;
  await db`
    INSERT INTO admin_areas_hfa_3 (admin_area_3, admin_area_2, admin_area_1)
    VALUES ('a3', 'a2', 'a1')
  `;
  await db`
    INSERT INTO admin_areas_hfa_4 (admin_area_4, admin_area_3, admin_area_2, admin_area_1)
    VALUES ('a4', 'a3', 'a2', 'a1')
  `;
  await db`
    INSERT INTO facilities_hfa (facility_id, admin_area_4, admin_area_3, admin_area_2, admin_area_1)
    VALUES ('f1', 'a4', 'a3', 'a2', 'a1')
  `;
  await db`INSERT INTO hfa_indicator_variant_groups (id, label) VALUES ('g', 'G')`;
  await db`
    INSERT INTO hfa_indicator_variant_items (id, group_id, label)
    VALUES ('item_a', 'g', 'A'), ('item_b', 'g', 'B')
  `;
  await db`
    INSERT INTO hfa_indicators (indicator_id, type, variant_group_id, updated_at)
    VALUES
      ('ind001', 'binary', 'g', ${LONG_AGO}),
      ('ind002', 'binary', NULL, ${LONG_AGO}),
      ('ind003', 'binary', NULL, ${LONG_AGO})
  `;
}

async function addVariable(
  db: Sql,
  timePoint: string,
  variableId: string,
): Promise<void> {
  await db`
    INSERT INTO hfa_variables (time_point, variable_id, variable_label, variable_type)
    VALUES (${timePoint}, ${variableId}, ${`Label of ${variableId}`}, 'select_one')
  `;
  await db`
    INSERT INTO hfa_variable_values (time_point, variable_id, value, value_label, sentinel_class)
    VALUES
      (${timePoint}, ${variableId}, 'A', 'Yes', ''),
      (${timePoint}, ${variableId}, '-99', 'Do not know', 'dont_know')
  `;
  await db`
    INSERT INTO hfa_data (facility_id, time_point, variable_id, value)
    VALUES ('f1', ${timePoint}, ${variableId}, 'A')
  `;
}

async function addCode(
  db: Sql,
  indicatorId: string,
  code: string,
  filterCode: string | null = null,
): Promise<void> {
  await db`
    INSERT INTO hfa_indicator_code (indicator_id, time_point, code, filter_code)
    VALUES (${indicatorId}, 'r1', ${code}, ${filterCode})
  `;
}

// Every row the migration may touch, in a fixed order.
async function snapshot(db: Sql) {
  return {
    variables: await db`
      SELECT * FROM hfa_variables ORDER BY time_point, variable_id
    `,
    values: await db`
      SELECT * FROM hfa_variable_values ORDER BY time_point, variable_id, value
    `,
    data: await db`
      SELECT * FROM hfa_data ORDER BY time_point, variable_id, facility_id
    `,
    indicators: await db`
      SELECT indicator_id, updated_at FROM hfa_indicators ORDER BY indicator_id
    `,
    code: await db`
      SELECT * FROM hfa_indicator_code ORDER BY indicator_id, time_point
    `,
    variantCode: await db`
      SELECT * FROM hfa_indicator_variant_code
      ORDER BY indicator_id, time_point, item_id
    `,
    runs: await db`
      SELECT id, status, error FROM hfa_import_runs ORDER BY id
    `,
  };
}

async function movedIndicators(db: Sql): Promise<string[]> {
  return (await db<{ indicator_id: string }[]>`
    SELECT indicator_id FROM hfa_indicators
    WHERE updated_at > ${LONG_AGO} ORDER BY indicator_id
  `).map((r) => r.indicator_id);
}

Deno.test("232 leaves a database whose ids and code are all lowercase as it was", async () => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await seed(db);
    await addVariable(db, "r1", "q1");
    await addVariable(db, "r1", "q_-99");
    await addCode(db, "ind001", 'q1 == "A" AND NOT q2 IN (1, 2)', "q3 > 0");
    await db`
      INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
      VALUES ('ind001', 'r1', 'item_a', 'q4 == "X"')
    `;
    const before = await snapshot(db);

    const logs = await migrate(db);

    assertEquals(await snapshot(db), before);
    assertEquals(logs, [
      "  [232_hfa_lowercase_ids] 0 variable ids renamed, 0 snippets folded, 0 indicators touched, 0 held import runs cancelled",
    ]);
  });
});

Deno.test("232 lowercases variable ids in two rounds through the cascade, and a second run changes nothing", async () => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await seed(db);
    await addVariable(db, "r1", "Q1");
    await addVariable(db, "r1", "Sh_03");
    await addVariable(db, "r1", "q2");
    await addVariable(db, "r2", "Q1");
    await addVariable(db, "r2", "É_1");

    await migrate(db);

    assertEquals(
      (await db`
        SELECT time_point, variable_id, variable_label, variable_type
        FROM hfa_variables ORDER BY time_point, variable_id COLLATE "C"
      `).map((r) => Object.values(r)),
      [
        ["r1", "q1", "Label of Q1", "select_one"],
        ["r1", "q2", "Label of q2", "select_one"],
        ["r1", "sh_03", "Label of Sh_03", "select_one"],
        ["r2", "q1", "Label of Q1", "select_one"],
        ["r2", "é_1", "Label of É_1", "select_one"],
      ],
    );
    assertEquals(
      (await db`
        SELECT time_point, variable_id, value, value_label, sentinel_class
        FROM hfa_variable_values
        ORDER BY time_point, variable_id COLLATE "C", value
      `).map((r) => Object.values(r)),
      [
        ["r1", "q1", "-99", "Do not know", "dont_know"],
        ["r1", "q1", "A", "Yes", ""],
        ["r1", "q2", "-99", "Do not know", "dont_know"],
        ["r1", "q2", "A", "Yes", ""],
        ["r1", "sh_03", "-99", "Do not know", "dont_know"],
        ["r1", "sh_03", "A", "Yes", ""],
        ["r2", "q1", "-99", "Do not know", "dont_know"],
        ["r2", "q1", "A", "Yes", ""],
        ["r2", "é_1", "-99", "Do not know", "dont_know"],
        ["r2", "é_1", "A", "Yes", ""],
      ],
    );
    assertEquals(
      (await db`
        SELECT facility_id, time_point, variable_id, value
        FROM hfa_data ORDER BY time_point, variable_id COLLATE "C"
      `).map((r) => Object.values(r)),
      [
        ["f1", "r1", "q1", "A"],
        ["f1", "r1", "q2", "A"],
        ["f1", "r1", "sh_03", "A"],
        ["f1", "r2", "q1", "A"],
        ["f1", "r2", "é_1", "A"],
      ],
    );
    assertEquals(await movedIndicators(db), []);

    const after = await snapshot(db);
    const logs = await migrate(db);
    assertEquals(await snapshot(db), after);
    assertEquals(logs, [
      "  [232_hfa_lowercase_ids] 0 variable ids renamed, 0 snippets folded, 0 indicators touched, 0 held import runs cancelled",
    ]);
  });
});

Deno.test("232 folds main, filter and variant code, keeps quoted text, bumps exactly the changed indicators, and leaves code that does not tokenize", async () => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await seed(db);
    await addCode(
      db,
      "ind001",
      "Q1 == 1 AND [Sh_03] IN (\"A\", 'B')",
      "Q2 > 0",
    );
    await db`
      INSERT INTO hfa_indicator_code (indicator_id, time_point, code)
      VALUES ('ind001', 'r2', 'Q9 == 2')
    `;
    await db`
      INSERT INTO hfa_indicator_variant_code (indicator_id, time_point, item_id, code)
      VALUES
        ('ind001', 'r1', 'item_a', 'Q4 == "X"'),
        ('ind001', 'r1', 'item_b', 'Q5 == 1')
    `;
    await addCode(db, "ind002", 'q1 == "A" OR NOT q2 == 1');
    await addCode(db, "ind003", 'Q1 == "A');

    const logs = await migrate(db);

    assertEquals(
      (await db`
        SELECT indicator_id, time_point, code, filter_code
        FROM hfa_indicator_code ORDER BY indicator_id, time_point
      `).map((r) => Object.values(r)),
      [
        ["ind001", "r1", "q1 == 1 AND [sh_03] IN (\"A\", 'B')", "q2 > 0"],
        ["ind001", "r2", "q9 == 2", null],
        ["ind002", "r1", 'q1 == "A" OR NOT q2 == 1', null],
        ["ind003", "r1", 'Q1 == "A', null],
      ],
    );
    assertEquals(
      (await db`
        SELECT item_id, code FROM hfa_indicator_variant_code ORDER BY item_id
      `).map((r) => Object.values(r)),
      [["item_a", 'q4 == "X"'], ["item_b", "q5 == 1"]],
    );
    assertEquals(await movedIndicators(db), ["ind001"]);
    assertEquals(logs, [
      "  [232_hfa_lowercase_ids] left as it was, since it does not tokenize: main code of indicator ind003, round r1",
      "  [232_hfa_lowercase_ids] 0 variable ids renamed, 5 snippets folded, 1 indicators touched, 0 held import runs cancelled",
    ]);

    await db`UPDATE hfa_indicators SET updated_at = ${LONG_AGO}`;
    const after = await snapshot(db);
    await migrate(db);
    assertEquals(await snapshot(db), after);
  });
});

Deno.test("232 cancels a held import whose staged ids hold a capital and drops its staging, and keeps one whose staged ids are lowercase", async () => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await seed(db);
    const stage = async (variableIds: string[]): Promise<number> => {
      const [{ id }] = await db<{ id: number }[]>`
        INSERT INTO hfa_import_runs (csv_config, time_point, status)
        VALUES ('{}', 'r1', 'needs_review') RETURNING id
      `;
      const names = hfaStagingTableNames(id);
      for (const table of [names.final, names.dictValues, names.facilities]) {
        await db.unsafe(`CREATE TABLE ${table} (variable_id text)`);
      }
      await db.unsafe(
        `CREATE TABLE ${names.dictVars} (time_point text, variable_id text)`,
      );
      for (const variableId of variableIds) {
        await db`
          INSERT INTO ${db(names.dictVars)} (time_point, variable_id)
          VALUES ('r1', ${variableId})
        `;
      }
      return id;
    };
    const stagedTables = async (runId: number): Promise<string[]> => {
      const tables: string[] = [];
      for (const table of Object.values(hfaStagingTableNames(runId))) {
        const [{ exists }] = await db<{ exists: boolean }[]>`
          SELECT to_regclass(${table}::text) IS NOT NULL AS exists
        `;
        if (exists) tables.push(table);
      }
      return tables;
    };
    const capitalised = await stage(["q1", "Sh_03"]);
    const lowercase = await stage(["q1", "q_-99"]);
    const keptTables = await stagedTables(lowercase);

    const logs = await migrate(db);

    assertEquals(
      (await db`
        SELECT id, status, error, ended_at IS NOT NULL AS ended
        FROM hfa_import_runs ORDER BY id
      `).map((r) => Object.values(r)),
      [
        [
          capitalised,
          "cancelled",
          "Cancelled by the release that stores HFA variable ids in lowercase. Start the import again.",
          true,
        ],
        [lowercase, "needs_review", null, false],
      ],
    );
    assertEquals(await stagedTables(capitalised), []);
    assertEquals(await stagedTables(lowercase), keptTables);
    assertEquals(keptTables.length, 4);
    assertEquals(logs, [
      "  [232_hfa_lowercase_ids] 0 variable ids renamed, 0 snippets folded, 0 indicators touched, 1 held import runs cancelled",
    ]);
  });
});

Deno.test("232 refuses every case at once, naming each round and id, and writes nothing", async () => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await seed(db);
    await db`
      INSERT INTO hfa_indicators (indicator_id, type) VALUES ('Ind009', 'binary')
    `;
    await addVariable(db, "r1", "IF");
    await addVariable(db, "r1", "IND002");
    await addVariable(db, "r1", "IND001__ITEM_A");
    await addVariable(db, "r1", "Sh_03");
    await addVariable(db, "r2", "Q1");
    await addVariable(db, "r2", "q1");
    await addCode(db, "ind001", "Sh_03 == 1");
    const before = await snapshot(db);

    const error = await assertRejects(() => migrate(db), Error);

    for (
      const line of [
        'indicator id "Ind009" holds a capital letter, and an indicator id cannot be renamed',
        'round "r2": variable ids "Q1", "q1" lowercase to the same id, "q1"',
        'round "r1": variable id "IF" lowercases to "if", which is a reserved name',
        'round "r1": variable id "IND002" lowercases to "ind002", which is an indicator id',
        'round "r1": variable id "IND001__ITEM_A" lowercases to "ind001__item_a", which is the variant column of indicator "ind001" and item "item_a"',
      ]
    ) {
      assert(error.message.includes(line), `missing: ${line}`);
    }
    assert(!error.message.includes("Sh_03"));
    assertEquals(await snapshot(db), before);
  });
});

const NO_READS: HfaLowercaseIdsReads = {
  indicatorIds: [],
  variables: [],
  variantItems: [],
  snippets: [],
  heldRuns: [],
};

Deno.test("the plan refuses each case on its own, naming its round and ids", () => {
  const cases: [Partial<HfaLowercaseIdsReads>, string][] = [
    [
      { indicatorIds: ["ind001", "Ind002"] },
      'indicator id "Ind002" holds a capital letter, and an indicator id cannot be renamed',
    ],
    [
      {
        variables: [
          { timePoint: "r1", variableId: "Q_1" },
          { timePoint: "r1", variableId: "q_1" },
        ],
      },
      'round "r1": variable ids "Q_1", "q_1" lowercase to the same id, "q_1"',
    ],
    [
      {
        variables: [
          { timePoint: "r1", variableId: "Ab" },
          { timePoint: "r2", variableId: "Ab" },
          { timePoint: "r2", variableId: "aB" },
        ],
      },
      'round "r2": variable ids "Ab", "aB" lowercase to the same id, "ab"',
    ],
    [
      { variables: [{ timePoint: "r1", variableId: "Weight" }] },
      'round "r1": variable id "Weight" lowercases to "weight", which is a reserved name',
    ],
    [
      {
        indicatorIds: ["ind007"],
        variables: [{ timePoint: "r2", variableId: "IND007" }],
      },
      'round "r2": variable id "IND007" lowercases to "ind007", which is an indicator id',
    ],
    [
      {
        variantItems: [{ indicatorId: "ind001", itemId: "item_a" }],
        variables: [{ timePoint: "r1", variableId: "Ind001__item_a" }],
      },
      'round "r1": variable id "Ind001__item_a" lowercases to "ind001__item_a", which is the variant column of indicator "ind001" and item "item_a"',
    ],
  ];
  for (const [reads, refusal] of cases) {
    assert(
      planHfaLowercaseIds({ ...NO_READS, ...reads }).refusals.includes(
        refusal,
      ),
      `missing: ${refusal}`,
    );
  }
  assertEquals(
    planHfaLowercaseIds({
      ...NO_READS,
      indicatorIds: ["ind001"],
      variables: [{ timePoint: "r1", variableId: "Q1" }],
      variantItems: [{ indicatorId: "ind001", itemId: "item_a" }],
    }).refusals,
    [],
  );
});
