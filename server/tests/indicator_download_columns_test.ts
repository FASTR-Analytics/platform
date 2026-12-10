// The HMIS dictionary download's header and rows (`hmisIndicatorsCsvTable`,
// lib/types/indicators.ts), and the file the browser saves from them.
//
//   deno task test:files server/tests/indicator_download_columns_test.ts

import { assert, assertEquals } from "@std/assert";
import { Csv, parseCsv } from "@timroberton/panther";
import { type HmisIndicator, hmisIndicatorsCsvTable } from "lib";

const OPAQUE_KEY = "opaque_key";

const DEFAULTS = {
  include_in_analysis: true,
  format_as: "number",
  thresholds: null,
  direction: null,
  target: null,
  expected_low_counts: false,
} as const;

const INDICATORS: HmisIndicator[] = [
  {
    ...DEFAULTS,
    indicator_common_id: "anc1",
    indicator_common_label: 'ANC "first", visit',
    definition: { type: "uploaded", data_id: OPAQUE_KEY },
    sort_order: 1,
  },
  {
    ...DEFAULTS,
    indicator_common_id: "penta1",
    indicator_common_label: "Penta 1",
    definition: {
      type: "dhis2_element",
      data_id: "fbfJHSPpUQD",
      dhis2_label: "Penta 1 doses",
    },
    expected_low_counts: true,
    sort_order: 2,
  },
  {
    ...DEFAULTS,
    indicator_common_id: "anc_all",
    indicator_common_label: "ANC, all",
    definition: { type: "sum", members: ["anc1", "penta1"] },
    include_in_analysis: false,
    sort_order: 3,
  },
  {
    ...DEFAULTS,
    indicator_common_id: "anc_ratio",
    indicator_common_label: "ANC ratio",
    definition: { type: "calculated", expression: "anc1 / penta1" },
    format_as: "percent",
    thresholds: {
      cutoffs: [0.5, 0.8],
      buckets: [{ color: "red", label: 'low, "check"' }, { color: "amber" }, {
        color: "green",
      }],
    },
    direction: "higher-is-better",
    target: 0.9,
    sort_order: 4,
  },
];

Deno.test("the HMIS dictionary download: indicator_common_id first, one row per indicator in the order given, an Uploaded indicator's key nowhere", () => {
  const table = hmisIndicatorsCsvTable(INDICATORS);
  assertEquals(table.colHeaders, [
    "indicator_common_id",
    "label",
    "type",
    "dhis2_id",
    "dhis2_label",
    "members",
    "expression",
    "include_in_analysis",
    "format_as",
    "thresholds",
    "direction",
    "target",
    "expected_low_counts",
  ]);
  assertEquals(table.aoa, [
    [
      "anc1",
      'ANC "first", visit',
      "uploaded",
      "",
      "",
      "",
      "",
      "true",
      "number",
      "",
      "",
      "",
      "false",
    ],
    [
      "penta1",
      "Penta 1",
      "dhis2_element",
      "fbfJHSPpUQD",
      "Penta 1 doses",
      "",
      "",
      "true",
      "number",
      "",
      "",
      "",
      "true",
    ],
    [
      "anc_all",
      "ANC, all",
      "sum",
      "",
      "",
      "anc1;penta1",
      "",
      "false",
      "number",
      "",
      "",
      "",
      "false",
    ],
    [
      "anc_ratio",
      "ANC ratio",
      "calculated",
      "",
      "",
      "",
      "anc1 / penta1",
      "true",
      "percent",
      '{"cutoffs":[0.5,0.8],"buckets":[{"color":"red","label":"low, \\"check\\""},{"color":"amber"},{"color":"green"}]}',
      "higher-is-better",
      "0.9",
      "false",
    ],
  ]);
  assert(table.aoa.every((row) => !row.includes(OPAQUE_KEY)));
});

Deno.test("the saved file reads back the same cells, commas and quotes included", () => {
  const table = hmisIndicatorsCsvTable(INDICATORS);
  assertEquals(parseCsv(new Csv(table).stringify()), [
    table.colHeaders,
    ...table.aoa,
  ]);
});
