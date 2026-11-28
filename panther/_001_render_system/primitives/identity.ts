// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { DimensionMember } from "../deps.ts";

// The part a hittable primitive reports where it is hit, and the parts a
// primitive paints (getPrimitiveParts): its body, a mark's label, and an
// axis's line, tick labels and axis label.
export type PrimitivePart =
  | "body"
  | "label"
  | "value"
  | "marker"
  | "link"
  | "header"
  | "line"
  | "tick-labels"
  | "axis-label";

export type PrimitiveItem = Readonly<Record<string, string>>;

// `@` marks an item key for a thing that is not data, as JSON-LD marks its
// reserved keys, so no reader takes it for a dimension.
export const FIGURE_TEXT_ITEM_KEY = "@figure-text";
export const REFERENCE_LINE_ITEM_KEY = "@reference-line";
export const SUB_CHART_TEXT_ITEM_KEY = "@sub-chart-text";

export type ItemCoordinate =
  | readonly [dimension: string, id: string]
  | undefined;

export function itemCoordinate(
  dimension: string | undefined,
  member: DimensionMember | undefined,
): ItemCoordinate {
  return dimension === undefined || member === undefined
    ? undefined
    : [dimension, member.id];
}

// Undefined when no coordinate is defined, never `{}`, so primitives that
// stand for no data member never share an item.
export function buildItem(
  coordinates: readonly ItemCoordinate[],
): PrimitiveItem | undefined {
  const item: Record<string, string> = {};
  for (const coordinate of coordinates) {
    if (coordinate === undefined) {
      continue;
    }
    const [dimension, id] = coordinate;
    if (Object.hasOwn(item, dimension)) {
      throw new Error(`Item names dimension "${dimension}" twice`);
    }
    item[dimension] = id;
  }
  return Object.keys(item).length > 0 ? item : undefined;
}

// The item's [dimension, id] pairs sorted by dimension in code-unit order
// (never localeCompare, which varies by locale), encoded as JSON, so no two
// items share a key whatever their ids contain.
export function computeItemKey(item: PrimitiveItem): string {
  return JSON.stringify(
    Object.keys(item).sort().map((dimension) => [dimension, item[dimension]]),
  );
}
