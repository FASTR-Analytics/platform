// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { MarkdownEdit } from "../types.ts";

export type SourceChange = MarkdownEdit["changes"][number];

export function toInsert(at: number, insert: string): SourceChange {
  return { from: at, to: at, insert };
}

// `changes` are in source order.
export function applyChanges(source: string, changes: SourceChange[]): string {
  const kept = changes.map(({ from, insert }, i) =>
    source.slice(changes[i - 1]?.to ?? 0, from) + insert
  );
  return kept.join("") + source.slice(changes.at(-1)?.to ?? 0);
}

// One change for each line that differs, where the lines pair up, or one for
// all of them.
export function smallestChanges(before: string, after: string): SourceChange[] {
  if (before === after) {
    return [];
  }
  const { start, end } = countShared(before, after);
  const beforeLines = before.slice(start, before.length - end).split("\n");
  const afterLines = after.slice(start, after.length - end).split("\n");
  if (beforeLines.length !== afterLines.length) {
    return [toChange(before, after, 0)];
  }
  let lineStart = start;
  return beforeLines.flatMap((line, i) => {
    const from = lineStart;
    lineStart += line.length + 1;
    return line === afterLines[i] ? [] : [toChange(line, afterLines[i], from)];
  });
}

function toChange(before: string, after: string, offset: number): SourceChange {
  const { start, end } = countShared(before, after);
  return {
    from: offset + start,
    to: offset + before.length - end,
    insert: after.slice(start, after.length - end),
  };
}

// How many UTF-16 units two texts share at their start, and at their end after
// that. The two halves of a char are shared together or not at all.
function countShared(
  before: string,
  after: string,
): { start: number; end: number } {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) {
    start++;
  }
  if (start > 0 && /[\uD800-\uDBFF]/.test(before[start - 1])) {
    start--;
  }
  let end = 0;
  while (
    end < most - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end++;
  }
  if (end > 0 && /[\uDC00-\uDFFF]/.test(before[before.length - end])) {
    end--;
  }
  return { start, end };
}
