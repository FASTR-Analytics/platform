// Pins the browser-built downloads' headers and rows: the HFA variables
// (lib/types/hfa_types.ts), and the ICEH data and indicators
// (lib/types/dataset_iceh.ts).
//
//   deno test -A --env-file server/tests/data_download_rows_test.ts

import { assertEquals } from "@std/assert";
import {
  type HfaDictionaryForValidation,
  hfaVariablesCsvTable,
  icehDataCsvTable,
  icehIndicatorsCsvTable,
} from "lib";

Deno.test("HFA variables: one row per value, time points and values in the read's order, a variable with no value as one blank row", () => {
  const dictionary: HfaDictionaryForValidation = {
    timePoints: [
      {
        timePoint: "2024",
        variables: [
          {
            variableId: "q1",
            variableLabel: "Has power",
            variableType: "select_one",
          },
          { variableId: "q2", variableLabel: "Beds", variableType: "integer" },
        ],
        values: [
          { variableId: "q1", value: "2", valueLabel: "No", sentinelClass: "" },
          {
            variableId: "q1",
            value: "1",
            valueLabel: 'Yes, "always"',
            sentinelClass: "",
          },
        ],
      },
      {
        timePoint: "2022",
        variables: [
          {
            variableId: "q1",
            variableLabel: "Has power",
            variableType: "select_one",
          },
        ],
        values: [
          {
            variableId: "q1",
            value: "-99",
            valueLabel: "Don't know",
            sentinelClass: "dont_know",
          },
        ],
      },
    ],
  };

  assertEquals(hfaVariablesCsvTable(dictionary), {
    colHeaders: [
      "time_point",
      "variable_id",
      "variable_label",
      "variable_type",
      "value",
      "value_label",
    ],
    aoa: [
      ["2024", "q1", "Has power", "select_one", "2", "No"],
      ["2024", "q1", "Has power", "select_one", "1", 'Yes, "always"'],
      ["2024", "q2", "Beds", "integer", "", ""],
      ["2022", "q1", "Has power", "select_one", "-99", "Don't know"],
    ],
  });
});

Deno.test("HFA variables: an empty dictionary gives the header alone", () => {
  assertEquals(hfaVariablesCsvTable({ timePoints: [] }).aoa, []);
});

Deno.test("ICEH data: the rows in the order given, a null cell as a blank", () => {
  assertEquals(
    icehDataCsvTable([
      {
        indicatorCode: "anc4",
        year: 2021,
        source: "DHS",
        strat: "wealth_quintiles",
        level: "Q1",
        estimate: 0.41,
        standardError: 0.02,
        sampleSize: 812,
      },
      {
        indicatorCode: "anc1",
        year: 2019,
        source: "MICS",
        strat: "area",
        level: "Rural",
        estimate: null,
        standardError: null,
        sampleSize: null,
      },
    ]),
    {
      colHeaders: [
        "iceh_indicator",
        "year",
        "source",
        "strat",
        "level",
        "estimate",
        "standard_error",
        "sample_size",
      ],
      aoa: [
        [
          "anc4",
          "2021",
          "DHS",
          "wealth_quintiles",
          "Q1",
          "0.41",
          "0.02",
          "812",
        ],
        ["anc1", "2019", "MICS", "area", "Rural", "", "", ""],
      ],
    },
  );
});

Deno.test("ICEH indicators: the indicators in the order given", () => {
  assertEquals(
    icehIndicatorsCsvTable([
      {
        indicatorCode: "pnc",
        indicatorName: "Postnatal care",
        category: "Maternal",
        numerator: "Women with a check, within 2 days",
        denominator: "Live births",
        sortOrder: 2,
      },
      {
        indicatorCode: "anc4",
        indicatorName: "Four antenatal visits",
        category: "Maternal",
        numerator: "Women with 4+ visits",
        denominator: "Live births",
        sortOrder: 1,
      },
    ]),
    {
      colHeaders: [
        "iceh_indicator",
        "indicator_name",
        "category",
        "numerator",
        "denominator",
      ],
      aoa: [
        [
          "pnc",
          "Postnatal care",
          "Maternal",
          "Women with a check, within 2 days",
          "Live births",
        ],
        [
          "anc4",
          "Four antenatal visits",
          "Maternal",
          "Women with 4+ visits",
          "Live births",
        ],
      ],
    },
  );
});
