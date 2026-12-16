// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MergedMarkdownStyle } from "./deps.ts";
import type { ParsedMarkdownItem, TextMarkdownItem } from "./types.ts";

// Inside a blockquote the quote's paragraph gap sets its blocks apart, and the
// items of one list keep the list's gap between them.
export function getQuotedBlockMargins(
  item: ParsedMarkdownItem | TextMarkdownItem,
  style: MergedMarkdownStyle,
): { top: number; bottom: number } {
  const blockGap = style.blockquote.paragraphGap;
  if (item.type !== "list-item") {
    return { top: blockGap, bottom: 0 };
  }
  const listGap = style.margins.list.gap;
  return {
    top: item.isFirstInList ? blockGap : listGap,
    bottom: item.isLastInList ? 0 : listGap,
  };
}
