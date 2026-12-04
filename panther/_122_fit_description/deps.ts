// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { getIntlLocale, resolveTS } from "../_000_utils/mod.ts";
export type { Language, TranslatableString } from "../_000_utils/mod.ts";
export { isOverflow } from "../_001_geometry/mod.ts";
export type {
  FigureOverflowCause,
  Primitive,
  PrimitiveItem,
  PrimitivePart,
} from "../_001_render_system/mod.ts";
export type {
  LayoutNodeId,
  LayoutOverflowCause,
} from "../_008_layouter/mod.ts";
export type { MeasuredFigure } from "../_011_figure_renderer/mod.ts";
export type { MeasuredMarkdown } from "../_105_markdown/mod.ts";
export type {
  MeasuredPage,
  PageHeaderFooterPartId,
  PageOverflowCause,
  PageStackPartId,
} from "../_121_page/mod.ts";
