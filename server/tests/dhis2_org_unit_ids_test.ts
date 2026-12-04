// Pins, on a live DHIS2, that goal 1's org unit id listing is exact: for each
// level-1 and level-2 unit, the ids under it are exactly the ids whose path
// holds it, and with the next level given, exactly those of them one level
// down. Runs when DHIS2_TEST_URL, DHIS2_TEST_USERNAME and DHIS2_TEST_PASSWORD
// are set, and is ignored otherwise:
//
//   DHIS2_TEST_URL=https://play.im.dhis2.org/stable-2-41-11 \
//   DHIS2_TEST_USERNAME=admin DHIS2_TEST_PASSWORD=district \
//   deno task test:files server/tests/dhis2_org_unit_ids_test.ts

import { assert, assertEquals } from "@std/assert";
import { type FetchOptions, getDHIS2 } from "../dhis2/common/base_fetcher.ts";
import { getOrgUnitIds } from "../dhis2/goal1_org_units_v2/mod.ts";

const LIVE_URL = Deno.env.get("DHIS2_TEST_URL");

function liveOptions(): FetchOptions {
  return {
    dhis2Credentials: {
      url: LIVE_URL ?? "",
      username: Deno.env.get("DHIS2_TEST_USERNAME") ?? "",
      password: Deno.env.get("DHIS2_TEST_PASSWORD") ?? "",
    },
    retryOptions: { maxAttempts: 1 },
  };
}

type PathRow = {
  id: string | null | undefined;
  path: string | null | undefined;
};

async function everyUnitPath(
  options: FetchOptions,
): Promise<{ id: string; segments: string[] }[]> {
  const params = new URLSearchParams();
  params.set("fields", "id,path");
  params.set("paging", "false");
  const res = await getDHIS2<{
    organisationUnits: PathRow[] | null | undefined;
  }>("/api/organisationUnits.json", options, params);
  return (res.organisationUnits ?? []).flatMap((row) =>
    row.id == null || row.path == null
      ? []
      : [{ id: row.id, segments: row.path.split("/").filter((s) => s !== "") }]
  );
}

function assertSameIds(actual: string[], expected: string[], what: string) {
  assertEquals(new Set(actual).size, actual.length, `${what}: an id twice`);
  assertEquals(actual.toSorted(), expected.toSorted(), what);
}

Deno.test({
  name:
    "live: the ids at or under each level-1 and level-2 unit are exactly those whose path holds it",
  ignore: LIVE_URL === undefined,
  async fn() {
    const options = liveOptions();
    const units = await everyUnitPath(options);
    const level2Count = units.filter((u) => u.segments.length === 2).length;
    assert(level2Count >= 2, `the server has ${level2Count} level-2 units`);
    for (const unit of units.filter((u) => u.segments.length <= 2)) {
      const level = unit.segments.length;
      const holding = units.filter((u) => u.segments.includes(unit.id));
      assertSameIds(
        await getOrgUnitIds({ under: unit.id }, options),
        holding.map((u) => u.id),
        `under ${unit.id}`,
      );
      assertSameIds(
        await getOrgUnitIds({ level: level + 1, under: unit.id }, options),
        holding
          .filter((u) => u.segments.length === level + 1)
          .map((u) => u.id),
        `level ${level + 1} under ${unit.id}`,
      );
    }
  },
});
