// Pins the HFA stage leg's column match, whose contract is the "HFA XLSForm"
// bullet of SYSTEM_06_ingestion.md. Runs the real stage leg on a throwaway
// database built from _main_database.sql on the dev postgres (the .env the
// test task loads), dropped afterwards.
//
//   deno test -A --env-file server/tests/hfa_csv_column_matching_test.ts

import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { encodeRawCsvHeader } from "lib";
import { utils, write } from "xlsx/xlsx.mjs";
import { getPgConnection } from "../db/postgres/connection_manager.ts";
import {
  dropHfaStagingTables,
  hfaStagingTableNames,
  stageHfaCsvIntoTables,
} from "../worker_routines/import_hfa_data_csv/stage_csv.ts";

const SCHEMA_PATH =
  new URL("../db/instance/_main_database.sql", import.meta.url)
    .pathname;
const DB_PREFIX = "hfa_column_matching_test_";

const admin = getPgConnection("postgres", { max: 1 });
for (
  const { datname } of await admin<{ datname: string }[]>`
    SELECT datname FROM pg_database WHERE datname LIKE ${DB_PREFIX + "%"}
  `
) {
  await admin.unsafe(`DROP DATABASE IF EXISTS ${datname} WITH (FORCE)`);
}
const dbName = `${DB_PREFIX}${Date.now()}`;
await admin.unsafe(`CREATE DATABASE ${dbName}`);
const db = getPgConnection(dbName, { max: 2 });
await db.file(SCHEMA_PATH);

await db`INSERT INTO admin_areas_hfa_1 (admin_area_1) VALUES ('A1')`;
await db`INSERT INTO admin_areas_hfa_2 (admin_area_2, admin_area_1) VALUES ('A2', 'A1')`;
await db`INSERT INTO admin_areas_hfa_3 (admin_area_3, admin_area_2, admin_area_1) VALUES ('A3', 'A2', 'A1')`;
await db`INSERT INTO admin_areas_hfa_4 (admin_area_4, admin_area_3, admin_area_2, admin_area_1) VALUES ('A4', 'A3', 'A2', 'A1')`;
await db`
  INSERT INTO facilities_hfa (facility_id, admin_area_4, admin_area_3, admin_area_2, admin_area_1)
  VALUES ('F1', 'A4', 'A3', 'A2', 'A1')
`;
await db`
  INSERT INTO hfa_time_points (label, period_id, sort_order)
  VALUES ('Round 1', '202401', 1)
`;
await db`
  INSERT INTO instance_config (config_key, config_json_value)
  VALUES ('structure_schema_hfa', ${
  JSON.stringify({
    adminDepth: 1,
    includeNames: false,
    includeTypes: false,
    includeOwnership: false,
    includeCustom1: false,
    includeCustom2: false,
    includeCustom3: false,
    includeCustom4: false,
    includeCustom5: false,
  })
})
`;

const tempPaths: string[] = [];

async function writeXlsForm(
  questions: string[][],
  choices: string[][],
): Promise<string> {
  const path = await Deno.makeTempFile({ suffix: ".xlsx" });
  tempPaths.push(path);
  const workbook = utils.book_new();
  utils.book_append_sheet(
    workbook,
    utils.aoa_to_sheet([
      ["type", "name", "label"],
      ["select_one facname", "id_fac", "Facility"],
      ...questions,
    ]),
    "survey",
  );
  utils.book_append_sheet(
    workbook,
    utils.aoa_to_sheet([
      ["list_name", "name", "label"],
      ["facname", "F1", "Facility one"],
      ...choices,
    ]),
    "choices",
  );
  await Deno.writeFile(
    path,
    new Uint8Array(write(workbook, { type: "array", bookType: "xlsx" })),
  );
  return path;
}

const xlsFormPath = await writeXlsForm(
  [
    ["calculate", "id_fac_name", "Facility name"],
    ["select_one yesno", "SERV_08B", "Service 8b"],
    ["integer", "hr_01", "Staff"],
    ["integer", "hr_02", "Doctors"],
    ["text", "com_notes", "Notes"],
  ],
  [
    ["yesno", "1", "Yes"],
    ["yesno", "0", "No"],
  ],
);

let runId = 0;

async function runStageLeg(lines: string[], xlsFormFilePath = xlsFormPath) {
  runId++;
  const csvPath = await Deno.makeTempFile({ suffix: ".csv" });
  tempPaths.push(csvPath);
  await Deno.writeTextFile(csvPath, lines.join("\n") + "\n");
  const headers = lines[0].split(",");
  return await stageHfaCsvIntoTables({
    importDb: db,
    csvFilePath: csvPath,
    csvFileName: "round.csv",
    xlsFormFilePath,
    mappings: {
      facilityIdColumn: encodeRawCsvHeader(headers.indexOf("id_fac"), "id_fac"),
      timePoint: "Round 1",
      rowFilters: [],
      dedupStrategy: "first",
      dedupOverrides: [],
      facilityColumns: {
        adminArea1: { value: "A1" },
        adminAreas: [],
        optional: {},
      },
      facilityChanges: [],
      recodes: {},
    },
    runId,
    onProgress: () => {},
  });
}

async function variableValues(table: string) {
  const rows = await db<{ variable_id: string; value: string }[]>`
    SELECT variable_id, value FROM ${db(table)} ORDER BY variable_id, value
  `;
  return rows.map((r) => ({ variable_id: r.variable_id, value: r.value }));
}

async function stage(lines: string[], xlsFormFilePath = xlsFormPath) {
  try {
    const result = await runStageLeg(lines, xlsFormFilePath);
    const names = hfaStagingTableNames(runId);
    const dictionaryVariables = await db<{ variable_id: string }[]>`
      SELECT variable_id FROM ${db(names.dictVars)} ORDER BY variable_id
    `;
    return {
      result,
      staged: await variableValues(names.final),
      dictionaryVariables: dictionaryVariables.map((r) => r.variable_id),
      dictionaryValues: await variableValues(names.dictValues),
    };
  } finally {
    await dropHfaStagingTables(db, runId, { keepFinal: false });
  }
}

async function stagingTablesOfLastRun() {
  return await db<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE tablename = ANY(${Object.values(hfaStagingTableNames(runId))})
  `;
}

Deno.test("a variable id is its question id lowercased, whatever case the form and the header use", async () => {
  const { result, staged, dictionaryVariables, dictionaryValues } = await stage(
    [
      "id_fac,SERV_08B,hr_01,HR_02",
      "F1,1,4,2",
    ],
  );
  assertEquals(staged, [
    { variable_id: "hr_01", value: "4" },
    { variable_id: "hr_02", value: "2" },
    { variable_id: "serv_08b", value: "1" },
  ]);
  assertEquals(dictionaryVariables, ["hr_01", "hr_02", "serv_08b"]);
  assertEquals(dictionaryValues, [
    { variable_id: "serv_08b", value: "0" },
    { variable_id: "serv_08b", value: "1" },
  ]);
  assertEquals(result.nCsvColsNotInXlsForm, 0);
  assertEquals(result.nXlsFormQuestionsNotInCsv, 0);
});

Deno.test("an ODK group path matches on its last segment, ignoring case", async () => {
  const { staged } = await stage([
    "id_fac,services/serv_08b",
    "F1,0",
  ]);
  assertEquals(staged, [{ variable_id: "serv_08b", value: "0" }]);
});

Deno.test("an expanded choice's variable id is lowercased, and a cell selects it by the form's code", async () => {
  const form = await writeXlsForm(
    [["select_multiple svc", "Q_7", "Services"]],
    [
      ["svc", "A", "Antenatal care"],
      ["svc", "B", "Birth"],
    ],
  );
  const { staged, dictionaryVariables, dictionaryValues } = await stage(
    ["id_fac,Q_7", "F1,A"],
    form,
  );
  assertEquals(staged, [
    { variable_id: "q_7_a", value: "1" },
    { variable_id: "q_7_b", value: "0" },
  ]);
  assertEquals(dictionaryVariables, ["q_7_a", "q_7_b"]);
  assertEquals(dictionaryValues, [
    { variable_id: "q_7_a", value: "0" },
    { variable_id: "q_7_a", value: "1" },
    { variable_id: "q_7_b", value: "0" },
    { variable_id: "q_7_b", value: "1" },
  ]);
});

Deno.test("two questions whose ids differ only in case abort staging before any table is created, naming both columns and the id", async () => {
  const form = await writeXlsForm(
    [
      ["integer", "Q1", "First count"],
      ["integer", "q1", "Second count"],
    ],
    [],
  );
  await assertRejects(
    () => runStageLeg(["id_fac,Q1,q1", "F1,1,2"], form),
    Error,
    `The variable id "q1" comes from both the CSV column "Q1" and the CSV column "q1"`,
  );
  assertEquals((await stagingTablesOfLastRun()).length, 0);
});

Deno.test("an expanded choice that gives another column's variable id aborts staging, naming both", async () => {
  const form = await writeXlsForm(
    [
      ["select_multiple ab", "q_1", "Options"],
      ["integer", "q_1_a", "Count"],
    ],
    [
      ["ab", "a", "Option a"],
      ["ab", "b", "Option b"],
    ],
  );
  await assertRejects(
    () => runStageLeg(["id_fac,q_1,q_1_a", "F1,a,3"], form),
    Error,
    `The variable id "q_1_a" comes from both the CSV column "q_1" (choice "a") and the CSV column "q_1_a"`,
  );
  assertEquals((await stagingTablesOfLastRun()).length, 0);
});

Deno.test("two choices of one question whose codes differ only in case abort staging, naming both choices", async () => {
  const form = await writeXlsForm(
    [["select_multiple ab", "q_2", "Options"]],
    [
      ["ab", "A", "Option A"],
      ["ab", "a", "Option a"],
    ],
  );
  await assertRejects(
    () => runStageLeg(["id_fac,q_2", "F1,A"], form),
    Error,
    `The variable id "q_2_a" comes from both the CSV column "q_2" (choice "A") and the CSV column "q_2" (choice "a")`,
  );
  assertEquals((await stagingTablesOfLastRun()).length, 0);
});

Deno.test("a select_one question's codes and its data values keep the form's and the file's case", async () => {
  const form = await writeXlsForm(
    [["select_one kind", "Q_8", "Kind"]],
    [
      ["kind", "A", "Alpha"],
      ["kind", "b", "Beta"],
    ],
  );
  const { staged, dictionaryValues } = await stage(
    ["id_fac,Q_8", "F1,A"],
    form,
  );
  assertEquals(staged, [{ variable_id: "q_8", value: "A" }]);
  assertEquals(dictionaryValues, [
    { variable_id: "q_8", value: "A" },
    { variable_id: "q_8", value: "b" },
  ]);
});

Deno.test("a question whose lowercased id is reserved aborts staging, naming its column", async () => {
  const form = await writeXlsForm([["integer", "IF", "Count"]], []);
  await assertRejects(
    () => runStageLeg(["id_fac,IF", "F1,1"], form),
    Error,
    `The variable id "if", from the CSV column "IF", is reserved`,
  );
  assertEquals((await stagingTablesOfLastRun()).length, 0);
});

Deno.test("the diagnostics name the unmatched columns and the importable questions with no column", async () => {
  const { result } = await stage([
    "id_fac,id_fac_name,serv_08b,extra_a,extra_b",
    "F1,Facility one,1,x,y",
  ]);
  assertEquals(result.nCsvColsNotInXlsForm, 2);
  assertEquals(result.csvColsNotInXlsFormSample, ["extra_a", "extra_b"]);
  assertEquals(result.nXlsFormQuestionsNotInCsv, 2);
  assertEquals(result.xlsFormQuestionsNotInCsvSample, ["hr_01", "hr_02"]);
});

Deno.test("two columns matching one question abort staging and name both", async () => {
  await assertRejects(
    () => stage(["id_fac,serv_08b,SERV_08B", "F1,1,0"]),
    Error,
    `The CSV columns "serv_08b" and "SERV_08B" both match the XLSForm question "SERV_08B"`,
  );
});

Deno.test("a file whose only column matching a staged question is the facility id column aborts before any table is created", async () => {
  const error = await assertRejects(
    () => runStageLeg(["id_fac,FOO,bar", "F1,1,2"]),
    Error,
  );
  assertStringIncludes(
    error.message,
    "No CSV column matches a question in the XLSForm",
  );
  assertStringIncludes(
    error.message,
    "4 questions of a staged type in the form",
  );
  assertEquals((await stagingTablesOfLastRun()).length, 0);
});

Deno.test("cleanup", async () => {
  await db.end();
  await admin.unsafe(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin.end();
  for (const path of tempPaths) await Deno.remove(path);
});
