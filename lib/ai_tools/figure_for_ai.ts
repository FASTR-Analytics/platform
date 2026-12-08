import {
  describeFigure,
  describeFigureFit,
  type FigureInputs,
  type MeasuredFigure,
} from "@timroberton/panther";
import { resolveTS } from "../translate/mod.ts";

// What every figure tool tells the model of a figure: panther's description
// of what its inputs show, then, where the tool holds the measure it drew, of
// how it fits, in English, as the rest of what the model reads is written.
export function describeFigureForAI(
  inputs: FigureInputs,
  measured?: MeasuredFigure,
): string {
  const shows = resolveTS(describeFigure(inputs), "en");
  return measured === undefined
    ? shows
    : `${shows} ${resolveTS(describeFigureFit(measured), "en")}`;
}
