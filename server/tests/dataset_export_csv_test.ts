// buildDatasetCsvResponse on a throwaway database built from
// _main_database.sql on the dev postgres (the .env the test task loads),
// dropped afterwards.
//
//   deno task test:files server/tests/dataset_export_csv_test.ts

import { assert, assertEquals } from "@std/assert";
import { parseCsv } from "@timroberton/panther";
import { generateDataKey } from "lib";
import type { Sql } from "postgres";
import { getPgConnection } from "../db/postgres/connection_manager.ts";
import { buildDatasetCsvResponse } from "../routes/instance/datasets.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "dataset_export_csv_test_";

const HMIS_HEADER = [
  "facility_id",
  "indicator_common_id",
  "period_id",
  "count",
];
const HFA_HEADER = ["facility_id", "time_point", "variable_id", "value"];

const UPLOADED_DATA_ID = generateDataKey();
const ELEMENT_DATA_ID = "fbfJHSPpUQD";

// 14 facilities × 1,812 periods = 25,368 rows: past two batches of 10,000.
const MANY_FACILITIES = 14;

async function seedAdminAreas(db: Sql, family: "hmis" | "hfa"): Promise<void> {
  await db.unsafe(`
    INSERT INTO admin_areas_${family}_1 VALUES ('A1');
    INSERT INTO admin_areas_${family}_2 VALUES ('A2', 'A1');
    INSERT INTO admin_areas_${family}_3 VALUES ('A3', 'A2', 'A1');
    INSERT INTO admin_areas_${family}_4 VALUES ('A4', 'A3', 'A2', 'A1');
  `);
}

async function csvRows(db: Sql, family: "hmis" | "hfa"): Promise<string[][]> {
  return parseCsv(await buildDatasetCsvResponse(db, family).text());
}

function sorted(rows: string[][]): string[][] {
  return rows.toSorted((a, b) => a.join("\0").localeCompare(b.join("\0")));
}

async function within<T>(ms: number, p: Promise<T>): Promise<T | "timeout"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

Deno.test("the dataset export streams each family's stored rows as CSV", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    await t.step("an empty table gives the header alone", async () => {
      assertEquals(
        await buildDatasetCsvResponse(db, "hmis").text(),
        HMIS_HEADER.join(",") + "\n",
      );
      assertEquals(
        await buildDatasetCsvResponse(db, "hfa").text(),
        HFA_HEADER.join(",") + "\n",
      );
    });

    await seedAdminAreas(db, "hmis");
    await db`
      INSERT INTO facilities_hmis
        (facility_id, admin_area_4, admin_area_3, admin_area_2, admin_area_1)
      SELECT 'f' || n, 'A4', 'A3', 'A2', 'A1'
      FROM generate_series(1, ${MANY_FACILITIES}) n
    `;
    await db`
      INSERT INTO indicators
        (indicator_common_id, indicator_common_label, definition_type, data_id)
      VALUES
        ('anc1', 'ANC 1', 'uploaded', ${UPLOADED_DATA_ID}),
        ('penta1', 'Penta 1', 'dhis2_element', ${ELEMENT_DATA_ID})
    `;
    await db`
      INSERT INTO dataset_hmis_versions (id, n_rows_total_imported)
      VALUES (1, 0)
    `;

    await t.step(
      "HMIS: the header and one row per dataset_hmis row, each under its indicator_common_id",
      async () => {
        await db`
          INSERT INTO dataset_hmis
            (facility_id, data_id, period_id, count, version_id)
          VALUES
            ('f1', ${UPLOADED_DATA_ID}, 202401, 5, 1),
            ('f1', ${UPLOADED_DATA_ID}, 202402, 0, 1),
            ('f2', ${UPLOADED_DATA_ID}, 202401, 12, 1),
            ('f2', ${ELEMENT_DATA_ID}, 202401, 7, 1)
        `;
        const text = await buildDatasetCsvResponse(db, "hmis").text();
        const [header, ...rows] = parseCsv(text);
        assertEquals(header, HMIS_HEADER);
        assertEquals(sorted(rows), [
          ["f1", "anc1", "202401", "5"],
          ["f1", "anc1", "202402", "0"],
          ["f2", "anc1", "202401", "12"],
          ["f2", "penta1", "202401", "7"],
        ]);
        assert(!text.includes(UPLOADED_DATA_ID));
      },
    );

    await t.step("more rows than one batch arrive complete", async () => {
      await db`DELETE FROM dataset_hmis`;
      await db`
        INSERT INTO dataset_hmis
          (facility_id, data_id, period_id, count, version_id)
        SELECT 'f' || f, ${UPLOADED_DATA_ID}, y * 100 + m, f + m, 1
        FROM generate_series(1, ${MANY_FACILITIES}) f,
          generate_series(1900, 2050) y,
          generate_series(1, 12) m
      `;
      const expected: string[][] = [];
      for (let f = 1; f <= MANY_FACILITIES; f++) {
        for (let y = 1900; y <= 2050; y++) {
          for (let m = 1; m <= 12; m++) {
            expected.push([
              `f${f}`,
              "anc1",
              String(y * 100 + m),
              String(f + m),
            ]);
          }
        }
      }
      const [header, ...rows] = await csvRows(db, "hmis");
      assertEquals(header, HMIS_HEADER);
      assertEquals(rows.length, expected.length);
      assertEquals(sorted(rows), sorted(expected));
    });

    await t.step(
      "after a read cancelled part-way, the same connection answers the next query",
      async () => {
        const [{ total }] = await db<{ total: number }[]>`
          SELECT count(*)::int AS total FROM dataset_hmis
        `;
        // Its own pool of one connection, ended with a timeout, so a
        // connection the cancel leaves hanging fails this step and the run
        // still exits: a hung connection in the harness's pool holds its end
        // forever.
        const connection = getPgConnection(db.options.database, { max: 1 });
        const backendPid = async () =>
          (await connection<{ pid: number }[]>`
            SELECT pg_backend_pid() AS pid
          `)[0].pid;
        try {
          const pid = await backendPid();
          // After one chunk, the header, the first batch is still being
          // fetched when the cancel lands; after two, the cancel lands between
          // batches.
          for (const chunks of [1, 2]) {
            const reader = buildDatasetCsvResponse(connection, "hmis").body!
              .getReader();
            const decoder = new TextDecoder();
            let text = "";
            for (let chunk = 0; chunk < chunks; chunk++) {
              const { value } = await reader.read();
              text += decoder.decode(value, { stream: true });
            }
            await reader.cancel();
            const rowsRead = text.split("\n").length - 2;
            assert(rowsRead < total, `${rowsRead} of ${total} rows read`);

            const answer = await within(5_000, backendPid());
            assert(
              answer !== "timeout",
              `no answer 5 s after a cancel at chunk ${chunks}`,
            );
            assertEquals(answer, pid, "the next query ran on a new connection");
          }
        } finally {
          await connection.end({ timeout: 1 });
        }
      },
    );

    await t.step(
      "HFA: the header, and a value with a comma, a quote and a line break reads back unchanged",
      async () => {
        const awkward = 'yes, "mostly"\nnot on Sundays';
        await seedAdminAreas(db, "hfa");
        await db`
          INSERT INTO facilities_hfa
            (facility_id, admin_area_4, admin_area_3, admin_area_2, admin_area_1)
          VALUES ('h1', 'A4', 'A3', 'A2', 'A1')
        `;
        await db`
          INSERT INTO hfa_time_points (label, period_id, sort_order)
          VALUES ('Round 1', '2024', 1)
        `;
        await db`
          INSERT INTO hfa_variables
            (time_point, variable_id, variable_label, variable_type)
          VALUES
            ('Round 1', 'note', 'Note', 'text'),
            ('Round 1', 'beds', 'Beds', 'integer')
        `;
        await db`
          INSERT INTO hfa_data (facility_id, time_point, variable_id, value)
          VALUES
            ('h1', 'Round 1', 'note', ${awkward}),
            ('h1', 'Round 1', 'beds', '12')
        `;
        const [header, ...rows] = await csvRows(db, "hfa");
        assertEquals(header, HFA_HEADER);
        assertEquals(sorted(rows), [
          ["h1", "Round 1", "beds", "12"],
          ["h1", "Round 1", "note", awkward],
        ]);
      },
    );
  });
});
