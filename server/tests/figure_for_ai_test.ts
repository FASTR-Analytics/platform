// Pins what every figure tool tells the model of a figure: panther's
// description of what its inputs show, then, where the tool holds the measure
// it drew, of how it fits, each in English. The descriptions' sentences are
// panther's, pinned there. The figure is measured by panther under the
// formula canvas, so no font is loaded.
//
//   deno test -A --no-check server/tests/figure_for_ai_test.ts

import { assertEquals } from "@std/assert";
import {
  describeFigure,
  describeFigureFit,
  type FigureInputs,
  measureFigureInFrame,
} from "@timroberton/panther";
import { describeFigureForAI, resolveTS } from "lib";
import { formulaRenderContext } from "./_formula_canvas.ts";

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

Deno.test("a figure is told as what it shows, then, where the tool holds its measure, how it fits, in English", () => {
  const shows = resolveTS(describeFigure(COVERAGE), "en");
  assertEquals(describeFigureForAI(COVERAGE), shows);
  const measured = measureFigureInFrame(formulaRenderContext(), 400, COVERAGE);
  assertEquals(
    describeFigureForAI(COVERAGE, measured),
    `${shows} ${resolveTS(describeFigureFit(measured), "en")}`,
  );
});
