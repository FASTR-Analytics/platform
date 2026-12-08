import { describeFigure, type FigureInputs } from "@timroberton/panther";
import { resolveTS } from "../translate/mod.ts";

// A figure a report write adds, under the key or id its body embeds it by,
// with the inputs the write built for it.
export type NewFigureForAI = { key: string; inputs: FigureInputs };

// What the report tools tell the model of the figures a write adds: what each
// one draws, in panther's description of its inputs, so the prose around it
// can be checked against its own period, areas and values.
export function describeNewFiguresForAI(
  figures: readonly NewFigureForAI[],
): string {
  return [
    "## What each new figure shows",
    "Every number the prose quotes about a figure must match it: the same period, the same areas, the same values. Where the text was written from other data, rewrite it from these.",
    ...figures.map(({ key, inputs }) =>
      `### figure:${key}\n${resolveTS(describeFigure(inputs), "en")}`
    ),
  ].join("\n\n");
}
