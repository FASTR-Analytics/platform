// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MeasuredFigure, TranslatableString } from "./deps.ts";
import { figureFitSentences } from "./_internal/figure_sentences.ts";
import { joinSentences } from "./_internal/language.ts";

// How a measured figure fits the rect it was measured in. It says nothing of
// what the figure shows: describeFigure says that, from the inputs. A caller
// that wants both calls both, describeFigure first.
export function describeFigureFit(
  measured: MeasuredFigure,
): TranslatableString {
  return joinSentences(figureFitSentences(measured));
}
