// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type {
  ColsLayoutNode,
  ContainerDecorationOptions,
  ContainerLayoutNode,
  ContainerStyleOptions,
  DividerDragUpdate,
  IdGenerator,
  ItemLayoutNode,
  ItemSizeMeasurer,
  LayoutGap,
  LayoutGapColDivider,
  LayoutGapColGap,
  LayoutGapRowGap,
  LayoutNode,
  LayoutNodeBase,
  LayoutNodeId,
  LayoutNodeNeed,
  LayoutOverflowCause,
  LayoutOverflowFault,
  MeasuredColsLayoutNode,
  MeasuredItemLayoutNode,
  MeasuredLayoutNode,
  MeasuredRowsLayoutNode,
  MeasureLayoutResult,
  ResolvedContainerDecoration,
  ResolvedContainerStyle,
  RowsLayoutNode,
  SizeConstraints,
} from "./types.ts";

export {
  isColsLayoutNode,
  isItemLayoutNode,
  isMeasuredColsLayoutNode,
  isMeasuredItemLayoutNode,
  isMeasuredRowsLayoutNode,
  isRowsLayoutNode,
  LAYOUT_COLUMNS,
} from "./types.ts";

export { createCachedMeasurer, measureLayout } from "./measure.ts";
export type { MeasureLayoutOptions } from "./measure.ts";

export { findFirstItem, walkLayout } from "./walk.ts";
export type { LayoutVisitor } from "./walk.ts";

export { renderContainerStyle } from "./render.ts";

export {
  cCols,
  cItem,
  createColsNode,
  createItemNode,
  createRowsNode,
  cRows,
  generateLayoutId,
} from "./id.ts";

export {
  findById,
  findByPoint,
  findNodeInDraft,
  findParentInDraft,
  getAllIds,
} from "./lookup.ts";
export type { NodeLookupResult, ParentLookupResult } from "./lookup.ts";

export { updateLayout } from "./update.ts";

export {
  addCol,
  addRow,
  applyDividerDragUpdate,
  canSplitIntoColumns,
  deleteNode,
  deleteNodeWithCleanup,
  insertSibling,
  moveNodeDown,
  moveNodeLeft,
  moveNodeRight,
  moveNodeUp,
  setColumnSpan,
  simplifyLayout,
  splitIntoColumns,
  splitIntoRows,
  swapNodeData,
  updateNodeData,
  updateNodeStyle,
} from "./operations.ts";

export { getDividerSnaps, getNearestDividerSnap } from "./divider_snaps.ts";
export type { DividerSnap } from "./divider_snaps.ts";

export {
  computeWeightedScore,
  generateCandidates,
  optimizeLayout,
  pickBestLayout,
  scoreLayouts,
} from "./optimizer.ts";
export type {
  LayoutScore,
  LayoutScoreWeights,
  LayoutStyleConfig,
  OptimizerConfig,
  OptimizerConstraint,
  ScoredLayout,
} from "./optimizer.ts";

export {
  getMinimumSpan,
  normalizeLayout,
  validateLayout,
} from "./_internal/normalize.ts";
