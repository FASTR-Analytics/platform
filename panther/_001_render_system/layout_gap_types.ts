// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type { RectCoordsDims } from "./deps.ts";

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
  // The layout node id of the cols node whose children it lies between.
  colsNodeId: string;
  rowIndex: number;
  afterColIndex: number;
  line: { x: number; y1: number; y2: number };
  // Global column grid positions: 11 of them for a 12-column grid.
  snapPositions: number[];
  // The column of the global grid (0 to 11) the left node starts at.
  leftStartColumn: number;
  leftSpan: number;
  rightSpan: number;
};

export type LayoutGap = LayoutGapRowGap | LayoutGapColGap | LayoutGapColDivider;
