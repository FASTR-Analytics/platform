// What a figure's data config reads its values through: the value prop as it
// is, or an unpivot into VALUE_PROPS, with each sample size read only from an
// `__n_` column a row holds. The last case draws a table through panther, so
// its sample sizes land on the cells they belong to.
//
//   deno test -A server/tests/figure_unpivot_test.ts

import { assertEquals } from "@std/assert";
import { getTableDataTransformed } from "@timroberton/panther";
import { figureValueColumns, VALUE_PROPS } from "lib";

const ROWS = [
  { area: "North", anc: 0.8, mmr: 225, __n_anc: 40 },
  { area: "South", anc: 0.6, mmr: 310, __n_anc: 35 },
];

Deno.test("one value prop off every slot is read as it is", () => {
  assertEquals(
    figureValueColumns({
      type: "chart",
      valueProps: ["anc"],
      valuePropsOnSlot: false,
      showSampleSizes: false,
      rows: ROWS,
    }),
    { unpivot: undefined, valueProp: "anc", nProp: undefined },
  );
});

Deno.test("one value prop on a slot is unpivoted, so the slot has its member", () => {
  assertEquals(
    figureValueColumns({
      type: "timeseries",
      valueProps: ["anc"],
      valuePropsOnSlot: true,
      showSampleSizes: false,
      rows: ROWS,
    }),
    {
      unpivot: { from: ["anc"], namesTo: VALUE_PROPS, valuesTo: "__value" },
      valueProp: "__value",
      nProp: undefined,
    },
  );
});

Deno.test("two value props are unpivoted in their order, on a slot or not", () => {
  for (const valuePropsOnSlot of [true, false]) {
    assertEquals(
      figureValueColumns({
        type: "pie",
        valueProps: ["mmr", "anc"],
        valuePropsOnSlot,
        showSampleSizes: false,
        rows: ROWS,
      }).unpivot,
      { from: ["mmr", "anc"], namesTo: VALUE_PROPS, valuesTo: "__value" },
    );
  }
});

Deno.test("a map unpivots its first value prop alone", () => {
  assertEquals(
    figureValueColumns({
      type: "map",
      valueProps: ["anc", "mmr"],
      valuePropsOnSlot: true,
      showSampleSizes: false,
      rows: ROWS,
    }).unpivot,
    { from: ["anc"], namesTo: VALUE_PROPS, valuesTo: "__value" },
  );
  assertEquals(
    figureValueColumns({
      type: "map",
      valueProps: ["anc", "mmr"],
      valuePropsOnSlot: false,
      showSampleSizes: false,
      rows: ROWS,
    }),
    { unpivot: undefined, valueProp: "anc", nProp: undefined },
  );
});

Deno.test("no value prop gives an unpivot of no column", () => {
  for (const type of ["table", "map"] as const) {
    assertEquals(
      figureValueColumns({
        type,
        valueProps: [],
        valuePropsOnSlot: false,
        showSampleSizes: false,
        rows: ROWS,
      }).unpivot,
      { from: [], namesTo: VALUE_PROPS, valuesTo: "__value" },
    );
  }
});

Deno.test("a sample size is read only from an n column a row holds", () => {
  assertEquals(
    figureValueColumns({
      type: "table",
      valueProps: ["anc", "mmr"],
      valuePropsOnSlot: true,
      showSampleSizes: true,
      rows: ROWS,
    }),
    {
      unpivot: {
        from: ["anc", "mmr"],
        namesTo: VALUE_PROPS,
        valuesTo: "__value",
        companions: { __n: { anc: "__n_anc" } },
      },
      valueProp: "__value",
      nProp: "__n",
    },
  );
  assertEquals(
    figureValueColumns({
      type: "table",
      valueProps: ["anc"],
      valuePropsOnSlot: false,
      showSampleSizes: true,
      rows: ROWS,
    }),
    { unpivot: undefined, valueProp: "anc", nProp: "__n_anc" },
  );
  assertEquals(
    figureValueColumns({
      type: "table",
      valueProps: ["mmr"],
      valuePropsOnSlot: false,
      showSampleSizes: true,
      rows: ROWS,
    }).nProp,
    undefined,
  );
  assertEquals(
    figureValueColumns({
      type: "table",
      valueProps: ["anc", "mmr"],
      valuePropsOnSlot: true,
      showSampleSizes: false,
      rows: ROWS,
    }).unpivot?.companions,
    undefined,
  );
});

Deno.test("a table with its value props on col draws each sample size on its cell", () => {
  const d = getTableDataTransformed({
    jsonArray: ROWS,
    jsonDataConfig: {
      ...figureValueColumns({
        type: "table",
        valueProps: ["anc", "mmr"],
        valuePropsOnSlot: true,
        showSampleSizes: true,
        rows: ROWS,
      }),
      rowProp: "area",
      colProp: VALUE_PROPS,
    },
  });
  assertEquals(d.aoa, [["0.8", "225"], ["0.6", "310"]]);
  assertEquals(d.nMatrix, [[40, undefined], [35, undefined]]);
});
