// getStructureItems on a throwaway database built from _main_database.sql on
// the dev postgres (the .env the test task loads), dropped afterwards.
//
//   deno task test:files server/tests/structure_items_order_test.ts

import { assertEquals } from "@std/assert";
import type { FacilityFamily, StructureSchema } from "lib";
import type { Sql } from "postgres";
import { getStructureItems } from "../db/instance/structure.ts";
import { withSchemaDb } from "./_harness/route_app.ts";

const DB_PREFIX = "structure_items_order_test_";

const SCHEMA: StructureSchema = {
  adminDepth: 1,
  includeNames: false,
  includeTypes: false,
  includeOwnership: false,
  includeCustom1: false,
  includeCustom2: false,
  includeCustom3: false,
  includeCustom4: false,
  includeCustom5: false,
};

const INSERTED_IDS = ["fac_c", "fac_a", "fac_d", "fac_b"];
const ORDERED_IDS = ["fac_a", "fac_b", "fac_c", "fac_d"];

async function seedFamily(db: Sql, family: FacilityFamily): Promise<void> {
  await db`
    INSERT INTO instance_config (config_key, config_json_value)
    VALUES (${`structure_schema_${family}`}, ${JSON.stringify(SCHEMA)})
  `;
  await db.unsafe(`
    INSERT INTO admin_areas_${family}_1 VALUES ('A1');
    INSERT INTO admin_areas_${family}_2 VALUES ('A2', 'A1');
    INSERT INTO admin_areas_${family}_3 VALUES ('A3', 'A2', 'A1');
    INSERT INTO admin_areas_${family}_4 VALUES ('A4', 'A3', 'A2', 'A1');
  `);
  for (const facilityId of INSERTED_IDS) {
    await db`
      INSERT INTO ${db(`facilities_${family}`)}
        (facility_id, admin_area_4, admin_area_3, admin_area_2, admin_area_1)
      VALUES (${facilityId}, 'A4', 'A3', 'A2', 'A1')
    `;
  }
}

async function readIds(
  db: Sql,
  family: FacilityFamily,
  limit?: number,
): Promise<string[]> {
  const res = await getStructureItems(db, family, limit);
  if (!res.success) throw new Error(res.err);
  return res.data.items.map((item) => item.facility_id);
}

Deno.test("the facilities read is ordered by facility_id, before its limit", async (t) => {
  await withSchemaDb(DB_PREFIX, async (db) => {
    for (const family of ["hmis", "hfa"] as const) {
      await seedFamily(db, family);

      await t.step(
        `${family}: every facility, in facility_id order`,
        async () => {
          assertEquals(await readIds(db, family), ORDERED_IDS);
        },
      );

      await t.step(
        `${family}: a limit takes the first ids in that order`,
        async () => {
          assertEquals(await readIds(db, family, 2), ORDERED_IDS.slice(0, 2));
        },
      );
    }
  });
});
