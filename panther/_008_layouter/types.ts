// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignV,
  ColorKeyOrString,
  Padding,
  PaddingOptions,
  RectCoordsDims,
  SizeConstraints,
} from "./deps.ts";

export type { SizeConstraints };

export const LAYOUT_COLUMNS = 12;

export type LayoutNodeId = string;

export type IdGenerator = () => LayoutNodeId;

export type ContainerDecorationOptions = {
  type: "quote";
  color?: ColorKeyOrString;
  size?: number;
  topMargin?: number;
};

export type ResolvedContainerDecoration =
  | { type: "none" }
  | {
    type: "quote";
    color: string;
    size: number;
    topMargin: number;
  };

export type ContainerStyleOptions = {
  padding?: PaddingOptions;
  backgroundColor?: ColorKeyOrString;
  borderColor?: ColorKeyOrString;
  borderWidth?: number;
  rectRadius?: number;
  decoration?: ContainerDecorationOptions;
  backgroundExtent?: "content" | "fill";
};

export type ResolvedContainerStyle = {
  padding: Padding;
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  rectRadius: number;
  decoration?: ResolvedContainerDecoration;
  backgroundExtent: "content" | "fill";
};

export type LayoutNodeBase = {
  id: LayoutNodeId;
  // Total heights, padding and border included. minH raises the minimum the
  // content needs and never lowers it, since content given less than that
  // does not fit. maxH replaces the content's maximum, never below the minimum.
  minH?: number;
  maxH?: number;
  span?: number;
};

export type RowsLayoutNode<U> = LayoutNodeBase & {
  type: "rows";
  children: LayoutNode<U>[];
};

export type ColsLayoutNode<U> = LayoutNodeBase & {
  type: "cols";
  children: LayoutNode<U>[];
};

export type ItemLayoutNode<U> = LayoutNodeBase & {
  type: "item";
  data: U;
  style?: ContainerStyleOptions;
  alignV?: AlignV;
};

export type LayoutNode<U> =
  | RowsLayoutNode<U>
  | ColsLayoutNode<U>
  | ItemLayoutNode<U>;

export type ContainerLayoutNode<U> = RowsLayoutNode<U> | ColsLayoutNode<U>;

export type MeasuredRowsLayoutNode<U> = RowsLayoutNode<U> & {
  rcd: RectCoordsDims;
  children: MeasuredLayoutNode<U>[];
  absoluteStartColumn: number;
  absoluteEndColumn: number;
  span: number;
};

export type MeasuredColsLayoutNode<U> = ColsLayoutNode<U> & {
  rcd: RectCoordsDims;
  children: MeasuredLayoutNode<U>[];
  absoluteStartColumn: number;
  absoluteEndColumn: number;
  span: number;
};

export type MeasuredItemLayoutNode<U> = Omit<ItemLayoutNode<U>, "style"> & {
  type: "item";
  resolvedStyle: ResolvedContainerStyle;
  rcd: RectCoordsDims;
  contentRcd: RectCoordsDims;
  styleRcd: RectCoordsDims;
  idealH: number;
  maxH: number;
  neededScalingToFitWidth?: "none" | number;
  absoluteStartColumn: number;
  absoluteEndColumn: number;
  span: number;
};

export type MeasuredLayoutNode<U> =
  | MeasuredRowsLayoutNode<U>
  | MeasuredColsLayoutNode<U>
  | MeasuredItemLayoutNode<U>;

export type ItemSizeMeasurer<T, U> = (
  ctx: T,
  item: ItemLayoutNode<U>,
  width: number,
) => SizeConstraints;

export type LayoutNodeNeed = {
  id: LayoutNodeId;
  need: number;
  // What it needs as the layout's only node, measured at the bounds' width.
  needAlone: number;
};

// "part" when a part needs more than the bounds alone, so no arrangement of
// the bounds holds it; "arrangement" when every part fits the bounds alone, so
// another arrangement holds them.
export type LayoutOverflowFault = "part" | "arrangement";

export type LayoutOverflowCause = {
  axis: "height" | "width";
  need: number;
  available: number;
  // The room any part has alone: the bounds' height or width.
  availableAlone: number;
  // Height: every item that adds to it, as a rows passes on what each of its
  // children names and a cols what its tallest children name (every one of
  // them where they tie), and a node whose own minH raises its minimum, named
  // in place of its content, so shrinking a node it does not name never
  // lowers the need. Width: the item wider than its rect, or the root of a
  // box of negative width.
  neededBy: LayoutNodeNeed[];
  fault: LayoutOverflowFault;
};

export type MeasureLayoutResult<U> = {
  measured: MeasuredLayoutNode<U>;
  // overflowCauses.length > 0, set where the list is built.
  overflow: boolean;
  overflowCauses: LayoutOverflowCause[];
  gaps: LayoutGap[];
};

export type LayoutGapRowGap = {
  type: "row-gap";
  afterRowIndex: number;
  rcd: RectCoordsDims;
};

export type LayoutGapColGap = {
  type: "col-gap";
  rowIndex: number;
  afterColIndex: number;
  rcd: RectCoordsDims;
};

export type LayoutGapColDivider = {
  type: "col-divider";
  colsNodeId: LayoutNodeId;
  rowIndex: number;
  afterColIndex: number;
  line: { x: number; y1: number; y2: number };
  snapPositions: number[]; // Global column grid positions (11 positions for 12-column grid)
  leftStartColumn: number; // Which column (0-11) the left node starts at in the global grid
  leftSpan: number; // Current span of left node
  rightSpan: number; // Current span of right node
};

export type LayoutGap = LayoutGapRowGap | LayoutGapColGap | LayoutGapColDivider;

export type DividerDragUpdate = {
  colsNodeId: LayoutNodeId;
  leftNodeId: LayoutNodeId;
  rightNodeId: LayoutNodeId;
  suggestedSpans: { left: number; right: number };
  totalSpans: number;
};

export function isRowsLayoutNode<U>(
  node: LayoutNode<U>,
): node is RowsLayoutNode<U> {
  return node.type === "rows";
}

export function isColsLayoutNode<U>(
  node: LayoutNode<U>,
): node is ColsLayoutNode<U> {
  return node.type === "cols";
}

export function isItemLayoutNode<U>(
  node: LayoutNode<U>,
): node is ItemLayoutNode<U> {
  return node.type === "item";
}

export function isMeasuredRowsLayoutNode<U>(
  node: MeasuredLayoutNode<U>,
): node is MeasuredRowsLayoutNode<U> {
  return node.type === "rows";
}

export function isMeasuredColsLayoutNode<U>(
  node: MeasuredLayoutNode<U>,
): node is MeasuredColsLayoutNode<U> {
  return node.type === "cols";
}

export function isMeasuredItemLayoutNode<U>(
  node: MeasuredLayoutNode<U>,
): node is MeasuredItemLayoutNode<U> {
  return node.type === "item";
}
