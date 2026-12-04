// Pins the backfill's reading of an applied plan file and its selection:
// the fields it requires, which indicators it names, the window it spans, and
// the plan it refuses; and which finished runs it reports as succeeded.
//
//   deno test -A --env-file server/tests/dhis2_id_fix_backfill_test.ts

import { assertEquals, assertThrows } from "@std/assert";
import {
  backfillRunSucceeded,
  backfillSelection,
  type Dhis2IdFixAction,
  type Dhis2IdFixPlan,
  readDhis2IdFixBackfillFile,
} from "../dhis2_id_fix/mod.ts";

function plan(
  actions: Dhis2IdFixAction[],
  sumRewrites: Dhis2IdFixPlan["sumRewrites"] = [],
): Dhis2IdFixPlan {
  return {
    dhis2Url: "https://dhis2.example.org",
    plannedAt: "2026-10-22T10:00:00.000Z",
    elementsChecked: actions.length,
    elementsHealthy: 0,
    createdElements: [],
    actions,
    sumRewrites,
    staleLedgerRows: [],
  };
}

const span = (count: number, first: number, last: number) => ({
  count,
  firstPeriodId: first,
  lastPeriodId: last,
});
const NONE = { count: 0, firstPeriodId: null, lastPeriodId: null };

Deno.test("the selection names every emptied Sum and calculated indicator and every rewritten Sum, over the emptied indicators' months only", () => {
  const selection = backfillSelection(plan(
    [
      {
        indicatorId: "anc1",
        dataId: "FormulaAa01",
        rows: span(40, 202101, 202604),
        outcome: "retarget",
        newDataId: "ElemAaaaaa1",
        dhis2Label: "ANC first visit",
      },
      {
        indicatorId: "anc_all",
        dataId: "FormulaBb02",
        rows: span(30, 202201, 202606),
        outcome: "to_sum",
        members: ["anc_first_visit", "anc_repeat"],
      },
      {
        indicatorId: "anc_empty",
        dataId: "FormulaCc03",
        rows: NONE,
        outcome: "to_sum",
        members: ["anc_first_visit"],
      },
      {
        indicatorId: "coverage",
        dataId: "FormulaDd04",
        rows: span(12, 202301, 202312),
        outcome: "to_calculated",
        expression: "(anc_first_visit / births)",
        formatAs: "percent",
      },
      {
        indicatorId: "gone",
        dataId: "NotFound001",
        rows: span(99, 201501, 202612),
        outcome: "to_uploaded",
        reason: "not in DHIS2",
      },
      {
        indicatorId: "visit_default",
        dataId: "ElemAaaaaa1.DefaultCoc1",
        rows: span(50, 201801, 202610),
        outcome: "duplicate",
        holder: "anc1",
        holderDataId: "ElemAaaaaa1",
        includeHolderInAnalysis: false,
      },
    ],
    [{ sumId: "outer", members: ["anc_first_visit", "anc_repeat"] }],
  ));
  assertEquals(selection, {
    kind: "window",
    indicatorIds: ["anc_all", "coverage", "outer"],
    startPeriod: 202201,
    endPeriod: 202606,
  });
});

Deno.test("the window runs from the earliest first month to the latest last month across the emptied indicators", () => {
  const selection = backfillSelection(plan([
    {
      indicatorId: "late",
      dataId: "FormulaAa01",
      rows: span(3, 202405, 202608),
      outcome: "to_sum",
      members: ["a"],
    },
    {
      indicatorId: "early",
      dataId: "FormulaBb02",
      rows: span(3, 201911, 202002),
      outcome: "to_calculated",
      expression: "(a / b)",
      formatAs: "percent",
    },
  ]));
  assertEquals(selection.startPeriod, 201911);
  assertEquals(selection.endPeriod, 202608);
  assertEquals(selection.indicatorIds, ["late", "early"]);
});

Deno.test("a plan that emptied no Sum or calculated indicator is refused, a rewritten Sum alone included", () => {
  const refused = (p: Dhis2IdFixPlan) =>
    assertThrows(
      () => backfillSelection(p),
      Error,
      "there is nothing to backfill",
    );
  refused(plan([]));
  refused(plan(
    [
      {
        indicatorId: "anc_empty",
        dataId: "FormulaCc03",
        rows: NONE,
        outcome: "to_sum",
        members: ["anc_first_visit"],
      },
      {
        indicatorId: "gone",
        dataId: "NotFound001",
        rows: span(99, 201501, 202612),
        outcome: "to_uploaded",
        reason: "not in DHIS2",
      },
      {
        indicatorId: "visit_default",
        dataId: "ElemAaaaaa1.DefaultCoc1",
        rows: span(50, 201801, 202610),
        outcome: "duplicate",
        holder: "anc1",
        holderDataId: "ElemAaaaaa1",
        includeHolderInAnalysis: false,
      },
    ],
    [{ sumId: "outer", members: ["anc1"] }],
  ));
});

Deno.test("the backfill reads a plan file by the fields it uses, so a file written before the plan gained a field still serves; anything else is refused", () => {
  const applied = {
    dhis2Url: "https://dhis2.example.org",
    plannedAt: "2026-10-21T10:00:00.000Z",
    elementsChecked: 1,
    elementsHealthy: 0,
    createdElements: [],
    actions: [{
      indicatorId: "anc_all",
      dataId: "FormulaBb02",
      rows: span(30, 202201, 202606),
      outcome: "to_sum",
      members: ["anc_first_visit"],
    }],
    sumRewrites: [],
  };
  const read = readDhis2IdFixBackfillFile(JSON.stringify(applied));
  assertEquals(read.dhis2Url, "https://dhis2.example.org");
  assertEquals(backfillSelection(read).indicatorIds, ["anc_all"]);
  for (
    const text of [
      JSON.stringify({ ...applied, sumRewrites: undefined }),
      JSON.stringify({ actions: [], sumRewrites: [] }),
      JSON.stringify([]),
    ]
  ) {
    assertThrows(
      () => readDhis2IdFixBackfillFile(text),
      Error,
      "not a plan file",
    );
  }
});

Deno.test("a completed run whose every pair succeeded has succeeded", () => {
  assertEquals(
    backfillRunSucceeded({
      status: "complete",
      totalPairs: 516,
      succeededPairs: 516,
    }),
    true,
  );
});

Deno.test("a completed run one pair short has not succeeded", () => {
  assertEquals(
    backfillRunSucceeded({
      status: "complete",
      totalPairs: 516,
      succeededPairs: 515,
    }),
    false,
  );
});

Deno.test("a completed run with no pair succeeded has not succeeded, as malawi's run of 2026-10-30", () => {
  assertEquals(
    backfillRunSucceeded({
      status: "complete",
      totalPairs: 1584,
      succeededPairs: 0,
    }),
    false,
  );
});

Deno.test("an errored or cancelled run has not succeeded, whatever its counts", () => {
  for (const status of ["error", "cancelled"] as const) {
    for (const [totalPairs, succeededPairs] of [[516, 516], [516, 0]]) {
      assertEquals(
        backfillRunSucceeded({ status, totalPairs, succeededPairs }),
        false,
        `${status} ${succeededPairs}/${totalPairs}`,
      );
    }
  }
});
