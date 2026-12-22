// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  MergedListLevel,
  MergedMarkdownStyle,
} from "./_3_merged_style_return_types.ts";

// The marker and indents of a list held by `level` others. The style names
// three levels; one below them takes the third's marker and steps in from the
// level above it by what the third steps in from the second.
export function getListLevelStyle(
  list: MergedMarkdownStyle["bulletList"],
  level: number,
): MergedListLevel {
  const { level0, level1, level2 } = list;
  const nBelowThird = level - 2;
  if (nBelowThird <= 0) {
    return [level0, level1, level2][level];
  }
  return {
    marker: level2.marker,
    markerIndent: level2.markerIndent +
      nBelowThird * (level2.markerIndent - level1.markerIndent),
    textIndent: level2.textIndent +
      nBelowThird * (level2.textIndent - level1.textIndent),
  };
}
