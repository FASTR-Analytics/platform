// Pins the dispatcher's choice of dataValueSets selector by DHIS2 release, the
// pull grouping each selector implies, the choice of pull roots, the split,
// the pull's control flow and the two query strings
// (import_hmis_data_dhis2/dispatch.ts), and the run detail's rule for naming
// the units (lib/dhis2_level1_units.ts), whose contract is the dispatcher
// bullet of SYSTEM_06_ingestion.md. Pure: no DHIS2, no database.
//
//   deno test -A --env-file server/tests/dhis2_pull_route_test.ts

import { assertEquals, assertRejects, assertStrictEquals } from "@std/assert";
import {
  type Dhis2Level1Units,
  type Dhis2OrgUnitName,
  pulledAndLeftOut,
} from "lib";
import { parseDhis2Release } from "../dhis2/common/system_info.ts";
import { orgUnitIdsSearchParams } from "../dhis2/goal1_org_units_v2/mod.ts";
import { monthlyDataSetId } from "../dhis2/goal2_indicators/element_eligibility.ts";
import {
  dataValueSetsSearchParams,
  dataValuesWithSetDefaults,
  type DHIS2DataValue,
} from "../dhis2/goal5_data_value_sets/mod.ts";
import {
  buildPullTasks,
  choosePullRoots,
  createPuller,
  type DvsCoveredPair,
  type ElementRoute,
  noPullRootMessage,
  pairKey,
  pullByForVersion,
  type PullScope,
  type PullTask,
  reduceDvsValues,
  splitScopes,
} from "../worker_routines/import_hmis_data_dhis2/dispatch.ts";

Deno.test("the release is read from every form DHIS2 reports", () => {
  assertEquals(parseDhis2Release("2.38.4"), 38);
  assertEquals(parseDhis2Release("2.39.0"), 39);
  assertEquals(parseDhis2Release("2.40.1"), 40);
  assertEquals(parseDhis2Release("2.44-SNAPSHOT"), 44);
  assertEquals(parseDhis2Release("40.2.0"), 40);
  assertEquals(parseDhis2Release("2.36"), 36);
  assertEquals(parseDhis2Release(""), undefined);
  assertEquals(parseDhis2Release(undefined), undefined);
  assertEquals(parseDhis2Release("SNAPSHOT"), undefined);
});

Deno.test("dataElement from 2.39, dataSet before, none when unreadable", () => {
  assertEquals(pullByForVersion("2.38.7"), "dataSet");
  assertEquals(pullByForVersion("2.36.0"), "dataSet");
  assertEquals(pullByForVersion("2.39.0"), "dataElement");
  assertEquals(pullByForVersion("2.40.1"), "dataElement");
  assertEquals(pullByForVersion("2.44-SNAPSHOT"), "dataElement");
  assertEquals(pullByForVersion(undefined), undefined);
  assertEquals(pullByForVersion("unknown"), undefined);
});

const ELEMENT_A = "ElemAaaaaa1";
const ELEMENT_B = "ElemBbbbbb1";
const COC = "CocAaaaaaa1";
const SET = "DsetAaaaaa1";

const routes = new Map<string, ElementRoute>([
  ["a", { kind: "dvs", dataElementId: ELEMENT_A, coc: undefined }],
  ["a.coc", { kind: "dvs", dataElementId: ELEMENT_A, coc: COC }],
  ["b", { kind: "dvs", dataElementId: ELEMENT_B, coc: undefined }],
  ["formula", { kind: "unknown", reason: "dhis2_indicator" }],
]);
const pairs = [
  { dataId: "a", periodId: 202402 },
  { dataId: "a", periodId: 202401 },
  { dataId: "a.coc", periodId: 202401 },
  { dataId: "b", periodId: 202401 },
  { dataId: "formula", periodId: 202401 },
];

function shape(tasks: PullTask[]) {
  return tasks.map((t) => [
    t.selector.kind,
    t.selector.id,
    t.periodId,
    t.coveredPairs.map((c) => c.dataId),
  ]);
}

Deno.test("by data element: one pull per element and month, operands share it, months in order", () => {
  const tasks = buildPullTasks(pairs, routes, "dataElement", new Map());
  assertEquals(shape(tasks), [
    ["dataElement", ELEMENT_A, 202401, ["a", "a.coc"]],
    ["dataElement", ELEMENT_A, 202402, ["a"]],
    ["dataElement", ELEMENT_B, 202401, ["b"]],
  ]);
  assertEquals(
    tasks[0]!.coveredPairs.map((c) => [c.dataElementId, c.coc]),
    [[ELEMENT_A, undefined], [ELEMENT_A, COC]],
  );
});

Deno.test("by data set: elements sharing a set share one pull; an element without a monthly set has none", () => {
  const tasks = buildPullTasks(
    pairs,
    routes,
    "dataSet",
    new Map([[ELEMENT_A, SET], [ELEMENT_B, SET]]),
  );
  assertEquals(shape(tasks), [
    ["dataSet", SET, 202401, ["a", "a.coc", "b"]],
    ["dataSet", SET, 202402, ["a"]],
  ]);
  const without = buildPullTasks(
    pairs,
    routes,
    "dataSet",
    new Map([[ELEMENT_A, SET]]),
  );
  assertEquals(
    without.flatMap((t) => t.coveredPairs.map((c) => c.dataId)),
    ["a", "a.coc", "a"],
  );
});

Deno.test("a field the export states once for the set is folded onto every value that lacks it", () => {
  const bare = {
    dataElement: ELEMENT_A,
    period: undefined,
    orgUnit: undefined,
    categoryOptionCombo: COC,
    attributeOptionCombo: undefined,
    value: "3",
    lastUpdated: undefined,
    deleted: false,
  };
  const own: DHIS2DataValue = {
    ...bare,
    period: "202312",
    orgUnit: "Fac2",
    attributeOptionCombo: "AocBbbbbbb1",
  };
  const values = dataValuesWithSetDefaults({
    period: "202401",
    orgUnit: "Root0000001",
    attributeOptionCombo: "AocAaaaaaa1",
    dataValues: [bare, own],
  });
  assertEquals(values[0], {
    ...bare,
    period: "202401",
    orgUnit: "Root0000001",
    attributeOptionCombo: "AocAaaaaaa1",
  });
  assertEquals(values[1], own);
  assertEquals(dataValuesWithSetDefaults({ dataValues: [bare] }), [bare]);
  assertEquals(dataValuesWithSetDefaults({ dataValues: undefined }), []);
});

Deno.test("a data-set pull is reduced per element: each pair takes only its element's values", () => {
  const value = (
    dataElement: string,
    orgUnit: string,
    raw: string,
    coc = COC,
  ): DHIS2DataValue => ({
    dataElement,
    period: "202401",
    orgUnit,
    categoryOptionCombo: coc,
    attributeOptionCombo: "AocAaaaaaa1",
    value: raw,
    lastUpdated: undefined,
    deleted: false,
  });
  const covered: DvsCoveredPair[] = [
    { dataId: "a", dataElementId: ELEMENT_A, coc: undefined, periodId: 202401 },
    { dataId: "a.coc", dataElementId: ELEMENT_A, coc: COC, periodId: 202401 },
    { dataId: "b", dataElementId: ELEMENT_B, coc: undefined, periodId: 202401 },
  ];
  const values = [
    value(ELEMENT_A, "Fac1", "3"),
    value(ELEMENT_A, "Fac1", "4", "CocBbbbbbb1"),
    value(ELEMENT_B, "Fac1", "10"),
    value("ElemCccccc1", "Fac1", "100"),
    value(ELEMENT_A, "Fac2", "x"),
  ];
  const reductions = reduceDvsValues(
    values,
    covered,
    new Set(["Fac1", "Fac2"]),
  );
  const of = (c: DvsCoveredPair) => reductions.get(pairKey(c))!;
  assertEquals(of(covered[0]!).rows, [{ facilityId: "Fac1", count: 7 }]);
  assertEquals(of(covered[1]!).rows, [{ facilityId: "Fac1", count: 3 }]);
  assertEquals(of(covered[2]!).rows, [{ facilityId: "Fac1", count: 10 }]);
  assertEquals(of(covered[0]!).skippedValues, 1);
  assertEquals(of(covered[2]!).skippedValues, 0);
});

Deno.test("the monthly data set is the first monthly one, none without", () => {
  assertEquals(
    monthlyDataSetId([
      { id: "A", periodType: "Quarterly" },
      { id: "M1", periodType: "Monthly" },
      { id: "M2", periodType: "Monthly" },
    ]),
    "M1",
  );
  assertEquals(
    monthlyDataSetId([{ id: "Q", periodType: "Quarterly" }]),
    undefined,
  );
  assertEquals(monthlyDataSetId([]), undefined);
  assertEquals(
    monthlyDataSetId([{ id: "X", periodType: undefined }]),
    undefined,
  );
});

// ============================================================================
// The choice of pull roots
// ============================================================================

const ROOT_A: Dhis2OrgUnitName = { id: "RootAaaaaa1", name: "MOH" };
const ROOT_B: Dhis2OrgUnitName = { id: "RootBbbbbb1", name: "Malawi" };
const ROOT_C: Dhis2OrgUnitName = { id: "RootCcccccc", name: "" };

function lister(lists: Record<string, string[]>) {
  const calls: string[] = [];
  return {
    calls,
    list: (unitId: string) => {
      calls.push(unitId);
      return Promise.resolve(lists[unitId] ?? []);
    },
  };
}

Deno.test("no level-1 unit gives no pull root, and nothing is listed", async () => {
  const l = lister({});
  assertEquals(await choosePullRoots([], new Set(["Fac1"]), l.list), {
    pullRoots: [],
    leftOut: [],
  });
  assertEquals(l.calls, []);
});

Deno.test("one level-1 unit is the pull root and is never listed, even with no in-scope facility under it", async () => {
  const l = lister({ [ROOT_A.id]: [ROOT_A.id] });
  const one = { pullRoots: [ROOT_A], leftOut: [] };
  assertEquals(await choosePullRoots([ROOT_A], new Set(["Fac1"]), l.list), one);
  assertEquals(await choosePullRoots([ROOT_A], new Set(), l.list), one);
  assertEquals(l.calls, []);
});

Deno.test("of two level-1 units, the one holding every in-scope facility is the pull root and the other is left out", async () => {
  const l = lister({
    [ROOT_A.id]: [ROOT_A.id, "Dist1", "Fac1", "Fac2"],
    [ROOT_B.id]: [ROOT_B.id, "Other1"],
  });
  assertEquals(
    await choosePullRoots([ROOT_B, ROOT_A], new Set(["Fac1", "Fac2"]), l.list),
    { pullRoots: [ROOT_A], leftOut: [ROOT_B] },
  );
  assertEquals(l.calls, [ROOT_B.id, ROOT_A.id]);
});

Deno.test("two level-1 units that each hold some in-scope facilities are both pull roots", async () => {
  const l = lister({
    [ROOT_A.id]: [ROOT_A.id, "Fac1"],
    [ROOT_B.id]: [ROOT_B.id, "Fac2"],
  });
  assertEquals(
    await choosePullRoots([ROOT_A, ROOT_B], new Set(["Fac1", "Fac2"]), l.list),
    { pullRoots: [ROOT_A, ROOT_B], leftOut: [] },
  );
});

Deno.test("three level-1 units that hold no in-scope facility give no pull root, all left out in the order given", async () => {
  const l = lister({
    [ROOT_A.id]: [ROOT_A.id, "Other1"],
    [ROOT_B.id]: [ROOT_B.id],
    [ROOT_C.id]: [ROOT_C.id, "Other2"],
  });
  assertEquals(
    await choosePullRoots([ROOT_C, ROOT_A, ROOT_B], new Set(["Fac1"]), l.list),
    { pullRoots: [], leftOut: [ROOT_C, ROOT_A, ROOT_B] },
  );
});

Deno.test("a level-1 unit that is itself an in-scope facility, listing only itself, is a pull root", async () => {
  const l = lister({
    [ROOT_A.id]: [ROOT_A.id],
    [ROOT_B.id]: [ROOT_B.id, "Other1"],
  });
  assertEquals(
    await choosePullRoots([ROOT_A, ROOT_B], new Set([ROOT_A.id]), l.list),
    { pullRoots: [ROOT_A], leftOut: [ROOT_B] },
  );
});

Deno.test("an in-scope facility in no list changes nothing", async () => {
  const l = lister({
    [ROOT_A.id]: [ROOT_A.id, "Fac1"],
    [ROOT_B.id]: [ROOT_B.id, "Other1"],
  });
  const without = await choosePullRoots(
    [ROOT_A, ROOT_B],
    new Set(["Fac1"]),
    l.list,
  );
  assertEquals(
    await choosePullRoots(
      [ROOT_A, ROOT_B],
      new Set(["Fac1", "Unknown1"]),
      l.list,
    ),
    without,
  );
  assertEquals(without, { pullRoots: [ROOT_A], leftOut: [ROOT_B] });
});

Deno.test("a list that lacks its own unit throws, whatever the other lists hold", async () => {
  for (
    const others of [
      { a: [ROOT_A.id, "Fac1"], c: [ROOT_C.id, "Fac2"] },
      { a: [ROOT_A.id], c: [ROOT_C.id] },
    ]
  ) {
    const l = lister({
      [ROOT_A.id]: others.a,
      [ROOT_B.id]: ["Fac1", "Fac2"],
      [ROOT_C.id]: others.c,
    });
    await assertRejects(
      () =>
        choosePullRoots(
          [ROOT_A, ROOT_C, ROOT_B],
          new Set(["Fac1", "Fac2"]),
          l.list,
        ),
      Error,
      "does not include Malawi (RootBbbbbb1) itself",
    );
  }
});

Deno.test("a run with no pull root is refused with a message naming the top-level units", () => {
  assertEquals(
    noPullRootMessage({ pullRoots: [], leftOut: [] }, 3),
    "DHIS2 has no top-level org unit, so there is nothing to pull values from.",
  );
  assertEquals(
    noPullRootMessage({ pullRoots: [], leftOut: [ROOT_B, ROOT_C] }, 1115),
    "None of the top-level org units in DHIS2 holds any of this platform's facilities (1115 in total), so there is nothing to pull values from. The top-level org units in DHIS2 are: Malawi (RootBbbbbb1), RootCcccccc. Check that the stored DHIS2 connection is for the server these facilities came from.",
  );
});

Deno.test("the run detail names the units only when the run pulled from some and left others out", () => {
  assertEquals(pulledAndLeftOut(undefined), false);
  assertEquals(
    pulledAndLeftOut({ pullRoots: [ROOT_A], leftOut: [] }),
    false,
  );
  assertEquals(
    pulledAndLeftOut({ pullRoots: [], leftOut: [ROOT_B] }),
    false,
  );
  assertEquals(
    pulledAndLeftOut({ pullRoots: [ROOT_A], leftOut: [ROOT_B] }),
    true,
  );
});

// ============================================================================
// The split
// ============================================================================

Deno.test("a root with two level-2 units splits into three scopes, the root without descendants first", () => {
  assertEquals(splitScopes([{ id: "R1", level2Ids: ["D1", "D2"] }]), [
    { orgUnits: ["R1"], children: false },
    { orgUnits: ["D1"], children: true },
    { orgUnits: ["D2"], children: true },
  ]);
});

Deno.test("a root with no level-2 unit is asked with its descendants", () => {
  assertEquals(splitScopes([{ id: "R1", level2Ids: [] }]), [
    { orgUnits: ["R1"], children: true },
  ]);
});

Deno.test("two roots keep their order and name no unit twice", () => {
  const scopes = splitScopes([
    { id: "R1", level2Ids: ["D1", "D2"] },
    { id: "R2", level2Ids: [] },
  ]);
  assertEquals(scopes, [
    { orgUnits: ["R1"], children: false },
    { orgUnits: ["D1"], children: true },
    { orgUnits: ["D2"], children: true },
    { orgUnits: ["R2"], children: true },
  ]);
  const named = scopes.flatMap((s) => s.orgUnits);
  assertEquals(new Set(named).size, named.length);
});

// ============================================================================
// The pull
// ============================================================================

const LEVEL1_UNITS: Dhis2Level1Units = {
  pullRoots: [ROOT_A, ROOT_C],
  leftOut: [ROOT_B],
};
const SIZE_REFUSAL = new Error(
  "DHIS2 response exceeded 100 MB: https://dhis2.example/api/dataValueSets.json",
);
const TIME_REFUSAL = new Error(
  "DHIS2 request timeout after 300000ms: https://dhis2.example/api/dataValueSets.json",
);

function valueAt(orgUnit: string): DHIS2DataValue {
  return {
    dataElement: ELEMENT_A,
    period: "202401",
    orgUnit,
    categoryOptionCombo: COC,
    attributeOptionCombo: "AocAaaaaaa1",
    value: "1",
    lastUpdated: undefined,
    deleted: false,
  };
}

function level2Reader(byRoot: Record<string, string[]>) {
  const calls: string[] = [];
  return {
    calls,
    read: (rootId: string) => {
      calls.push(rootId);
      return Promise.resolve(byRoot[rootId] ?? []);
    },
  };
}

// Answers request i with answer(scope, i), recording every scope asked.
function scopeFetcher(
  answer: (scope: PullScope, i: number) => Promise<DHIS2DataValue[]>,
) {
  const scopes: PullScope[] = [];
  return {
    scopes,
    fetch: (scope: PullScope) => {
      scopes.push(scope);
      return answer(scope, scopes.length - 1);
    },
  };
}

// Refuses the first request with `refusal`, then answers one value per org
// unit a scope names.
function refusedThenSplit(refusal: Error = SIZE_REFUSAL) {
  return scopeFetcher((scope, i) =>
    i === 0
      ? Promise.reject(refusal)
      : Promise.resolve(scope.orgUnits.map(valueAt))
  );
}

Deno.test("a pull answered first time makes one request over every pull root with descendants, and reads no level-2 id", async () => {
  const reader = level2Reader({});
  const pull = createPuller(LEVEL1_UNITS, reader.read);
  const f = scopeFetcher(() => Promise.resolve([valueAt("Fac1")]));
  assertEquals(await pull(f.fetch), [valueAt("Fac1")]);
  assertEquals(f.scopes, [
    { orgUnits: [ROOT_A.id, ROOT_C.id], children: true },
  ]);
  assertEquals(reader.calls, []);
});

Deno.test("a pull refused for size or time reads each pull root's level-2 ids and splits, in order", async () => {
  for (const refusal of [SIZE_REFUSAL, TIME_REFUSAL]) {
    const reader = level2Reader({ [ROOT_A.id]: ["DistA1", "DistA2"] });
    const pull = createPuller(LEVEL1_UNITS, reader.read);
    const f = refusedThenSplit(refusal);
    const values = await pull(f.fetch);
    assertEquals(reader.calls, [ROOT_A.id, ROOT_C.id]);
    assertEquals(f.scopes, [
      { orgUnits: [ROOT_A.id, ROOT_C.id], children: true },
      { orgUnits: [ROOT_A.id], children: false },
      { orgUnits: ["DistA1"], children: true },
      { orgUnits: ["DistA2"], children: true },
      { orgUnits: [ROOT_C.id], children: true },
    ]);
    assertEquals(
      values.map((v) => v.orgUnit),
      [ROOT_A.id, "DistA1", "DistA2", ROOT_C.id],
    );
  }
});

Deno.test("a second refused pull of the same puller reads no level-2 id again", async () => {
  const reader = level2Reader({ [ROOT_A.id]: ["DistA1"] });
  const pull = createPuller(LEVEL1_UNITS, reader.read);
  await pull(refusedThenSplit().fetch);
  const f = refusedThenSplit();
  await pull(f.fetch);
  assertEquals(reader.calls, [ROOT_A.id, ROOT_C.id]);
  assertEquals(f.scopes.length, 4);
});

Deno.test("a level-2 read that rejects rejects the pull, and the next refused pull reads again", async () => {
  const calls: string[] = [];
  let fail = true;
  const pull = createPuller(LEVEL1_UNITS, (rootId) => {
    calls.push(rootId);
    return fail
      ? Promise.reject(new Error("level-2 read failed"))
      : Promise.resolve(rootId === ROOT_A.id ? ["DistA1"] : []);
  });
  await assertRejects(
    () => pull(refusedThenSplit().fetch),
    Error,
    "level-2 read failed",
  );
  fail = false;
  const values = await pull(refusedThenSplit().fetch);
  assertEquals(calls, [ROOT_A.id, ROOT_C.id, ROOT_A.id, ROOT_C.id]);
  assertEquals(
    values.map((v) => v.orgUnit),
    [ROOT_A.id, "DistA1", ROOT_C.id],
  );
});

Deno.test("pulls refused while the level-2 read is pending share it", async () => {
  const calls: string[] = [];
  const pending = Promise.withResolvers<string[]>();
  const pull = createPuller(LEVEL1_UNITS, (rootId) => {
    calls.push(rootId);
    return rootId === ROOT_A.id ? pending.promise : Promise.resolve([]);
  });
  const first = pull(refusedThenSplit().fetch);
  const second = pull(refusedThenSplit().fetch);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEquals(calls, [ROOT_A.id, ROOT_C.id]);
  pending.resolve(["DistA1"]);
  const expected = [ROOT_A.id, "DistA1", ROOT_C.id];
  assertEquals((await first).map((v) => v.orgUnit), expected);
  assertEquals((await second).map((v) => v.orgUnit), expected);
  assertEquals(calls, [ROOT_A.id, ROOT_C.id]);
});

Deno.test("pulls refused while the level-2 read is pending all reject when it rejects, and the next refused pull reads again", async () => {
  const calls: string[] = [];
  const pending = Promise.withResolvers<string[]>();
  let reading = pending.promise;
  const pull = createPuller(LEVEL1_UNITS, (rootId) => {
    calls.push(rootId);
    return rootId === ROOT_A.id ? reading : Promise.resolve([]);
  });
  const first = pull(refusedThenSplit().fetch);
  const second = pull(refusedThenSplit().fetch);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEquals(calls, [ROOT_A.id, ROOT_C.id]);
  pending.reject(new Error("level-2 read failed"));
  await assertRejects(() => first, Error, "level-2 read failed");
  await assertRejects(() => second, Error, "level-2 read failed");
  reading = Promise.resolve(["DistA1"]);
  const values = await pull(refusedThenSplit().fetch);
  assertEquals(calls, [ROOT_A.id, ROOT_C.id, ROOT_A.id, ROOT_C.id]);
  assertEquals(
    values.map((v) => v.orgUnit),
    [ROOT_A.id, "DistA1", ROOT_C.id],
  );
});

Deno.test("a rejection of a split's request is rethrown, whatever its message, and no further request is made", async () => {
  for (
    const splitError of [
      SIZE_REFUSAL,
      TIME_REFUSAL,
      new Error("DHIS2 API Error (500): Internal Server Error"),
    ]
  ) {
    const reader = level2Reader({ [ROOT_A.id]: ["DistA1", "DistA2"] });
    const pull = createPuller(LEVEL1_UNITS, reader.read);
    const f = scopeFetcher((scope, i) =>
      i === 0
        ? Promise.reject(SIZE_REFUSAL)
        : scope.orgUnits[0] === "DistA1"
        ? Promise.reject(splitError)
        : Promise.resolve(scope.orgUnits.map(valueAt))
    );
    const error = await assertRejects(() => pull(f.fetch));
    assertStrictEquals(error, splitError);
    assertEquals(f.scopes.map((s) => s.orgUnits[0]), [
      ROOT_A.id,
      ROOT_A.id,
      "DistA1",
    ]);
  }
});

Deno.test("any other rejection of the first request is rethrown and no level-2 id is read", async () => {
  const refusal = new Error(
    "DHIS2 API Error (409): User is not allowed to view org unit: RootBbbbbb1",
  );
  const reader = level2Reader({ [ROOT_A.id]: ["DistA1"] });
  const pull = createPuller(LEVEL1_UNITS, reader.read);
  const f = scopeFetcher(() => Promise.reject(refusal));
  assertStrictEquals(await assertRejects(() => pull(f.fetch)), refusal);
  assertEquals(f.scopes.length, 1);
  assertEquals(reader.calls, []);
});

Deno.test("when no pull root has a level-2 id the pull's own error is rethrown and nothing more is asked", async () => {
  const reader = level2Reader({});
  const pull = createPuller(LEVEL1_UNITS, reader.read);
  const f = refusedThenSplit();
  assertStrictEquals(await assertRejects(() => pull(f.fetch)), SIZE_REFUSAL);
  assertEquals(f.scopes.length, 1);
});

Deno.test("a split part of 200,000 values is returned whole", async () => {
  const big = Array.from({ length: 200_000 }, () => valueAt("DistA1"));
  const reader = level2Reader({ [ROOT_A.id]: ["DistA1"] });
  const pull = createPuller(LEVEL1_UNITS, reader.read);
  const f = scopeFetcher((scope, i) =>
    i === 0
      ? Promise.reject(SIZE_REFUSAL)
      : Promise.resolve(scope.orgUnits[0] === "DistA1" ? big : [])
  );
  assertEquals((await pull(f.fetch)).length, 200_000);
});

// ============================================================================
// The query strings
// ============================================================================

Deno.test("a dataValueSets request names one orgUnit per id and sends children as told", () => {
  const params = (children: boolean) =>
    Array.from(
      dataValueSetsSearchParams({
        selector: { kind: "dataElement", id: ELEMENT_A },
        orgUnits: [ROOT_A.id, ROOT_C.id],
        children,
        period: "202401",
      }),
    );
  assertEquals(params(false), [
    ["dataElement", ELEMENT_A],
    ["orgUnit", ROOT_A.id],
    ["orgUnit", ROOT_C.id],
    ["children", "false"],
    ["period", "202401"],
  ]);
  assertEquals(params(true)[3], ["children", "true"]);
});

Deno.test("an org unit id listing asks for ids, unpaged, with one filter per given field", () => {
  const params = (where: { level?: number; under?: string }) =>
    Array.from(orgUnitIdsSearchParams(where));
  assertEquals(params({}), [["fields", "id"], ["paging", "false"]]);
  assertEquals(params({ level: 2 }), [
    ["fields", "id"],
    ["filter", "level:eq:2"],
    ["paging", "false"],
  ]);
  assertEquals(params({ under: ROOT_A.id }), [
    ["fields", "id"],
    ["filter", `path:like:${ROOT_A.id}`],
    ["paging", "false"],
  ]);
  assertEquals(params({ level: 2, under: ROOT_A.id }), [
    ["fields", "id"],
    ["filter", "level:eq:2"],
    ["filter", `path:like:${ROOT_A.id}`],
    ["paging", "false"],
  ]);
});
