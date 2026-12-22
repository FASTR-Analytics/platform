// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import {
  isHolder,
  isItem,
  type MarkedBlock,
  type MarkedSource,
} from "./marked_source.ts";

// The quotes and items that hold a line, outermost first.
export function readLineBlocks(
  { blocks }: MarkedSource,
  line: number,
): MarkedBlock[] {
  return blocks.filter((block) => {
    const { firstLine, lastLine } = block.markers[0];
    return isHolder(block) && firstLine <= line && line <= lastLine;
  });
}

// The item that holds a line: the innermost, or the outermost of those that start
// on the same line as that one.
export function findHoldingItem(held: MarkedBlock[]): MarkedBlock | undefined {
  const firstLineOf = ({ markers: [marker] }: MarkedBlock) => marker.firstLine;
  const innermost = held.findLast(isItem);
  return innermost &&
    held.find((block) =>
      isItem(block) && firstLineOf(block) === firstLineOf(innermost)
    );
}

// The item a line is of: the one that holds it, up to the end of its first text.
// A line after that is of no item, so a marker put on it nests it in that one.
export function findLineItem(
  { texts }: MarkedSource,
  line: number,
  held: MarkedBlock[],
): MarkedBlock | undefined {
  const item = findHoldingItem(held);
  const first = item && texts.find(({ marked }) => marked.includes(item));
  return first && line > first.lastLine ? undefined : item;
}
