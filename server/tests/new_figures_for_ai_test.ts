// Pins what the report tools tell the model of the figures a write adds: the
// block's heading and instruction, then, under each figure's key, panther's
// description of the inputs the write built, and no rows. The description's
// sentences are panther's, pinned there.
//
//   deno test -A --no-check server/tests/new_figures_for_ai_test.ts

import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { describeFigure, type FigureInputs } from "@timroberton/panther";
import { describeNewFiguresForAI, resolveTS } from "lib";

// Two districts' coverage, written under "auto-percent", the default.
const COVERAGE: FigureInputs = {
  figureType: "chart-ov",
  data: {
    jsonArray: [
      { district: "Zomba", v: 0.25 },
      { district: "Blantyre", v: 0.5 },
    ],
    jsonDataConfig: { valueProp: "v", indicatorProp: "district" },
  },
};

const BY_YEAR: FigureInputs = {
  figureType: "table",
  data: {
    jsonArray: [
      { district: "Zomba", year: "2024", v: 0.25 },
      { district: "Zomba", year: "2025", v: 0.3 },
    ],
    jsonDataConfig: {
      valueProp: "v",
      rowProp: "district",
      colProp: "year",
    },
  },
};

Deno.test("a new figure is told as what it shows, under its key, and never as its rows", () => {
  const text = describeNewFiguresForAI([
    { key: "cov", inputs: COVERAGE },
    { key: "f2a", inputs: BY_YEAR },
  ]);
  assertEquals(
    text,
    [
      "## What each new figure shows",
      "Every number the prose quotes about a figure must match it: the same period, the same areas, the same values. Where the text was written from other data, rewrite it from these.",
      `### figure:cov\n${resolveTS(describeFigure(COVERAGE), "en")}`,
      `### figure:f2a\n${resolveTS(describeFigure(BY_YEAR), "en")}`,
    ].join("\n\n"),
  );
  assertStringIncludes(text, "The values are Zomba: 25%; Blantyre: 50%.");
  assert(!text.includes("## Data (CSV)"), "the text holds a CSV of rows");
});
