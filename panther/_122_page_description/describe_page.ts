// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  type FigureDescriptionOptions,
  joinSentences,
  type LayoutNodeId,
  type PageInputs,
  type TranslatableString,
} from "./deps.ts";
import { everyPageSentences, pageDescriberOf } from "./_internal/describers.ts";
import type { PageNames } from "./_internal/page_names.ts";

export type PageDescriptionOptions = {
  // The options each figure of the page is described with, by the id of the
  // layout node that holds it.
  figure?: (id: LayoutNodeId) => FigureDescriptionOptions | undefined;
};

// What a page shows, read from its inputs alone, so the same at any size,
// each of its figures as describeFigure states it. It says nothing of how the
// page fits: describePageFit says that, from a measure. A caller that wants
// both calls both, this one first.
export function describePage(
  page: PageInputs,
  names: PageNames,
  options: PageDescriptionOptions = {},
): TranslatableString {
  return joinSentences([
    ...pageDescriberOf(page)(page, names, options),
    ...everyPageSentences(page),
  ]);
}
