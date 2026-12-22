// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { buildPageLayout } from "./build_page_layout.ts";
export type { LayoutInput } from "./build_page_layout.ts";
export { measureHeaderFooterHeights } from "./measure_header_footer_heights.ts";
export type { MeasuredHeaderFooterHeights } from "./measure_header_footer_heights.ts";
export { PageRenderer } from "./page_renderer.ts";
export type {
  CoverPageInputs,
  FreeformPageInputs,
  HeaderFooterInputs,
  MeasuredCoverPage,
  MeasuredFreeformPage,
  MeasuredPage,
  MeasuredPageContentItem,
  MeasuredSectionPage,
  PageAnnotation,
  PageAnnotationRect,
  PageContentItem,
  PageContentItemType,
  PageHeaderFooterPartId,
  PageHeaderFooterPartNeed,
  PageImageInputs,
  PageInputs,
  PageInputsBase,
  PageOverflowCause,
  PageSpacerInputs,
  PageStackPartId,
  PageStackPartNeed,
  SectionPageInputs,
  SlideExportSizeOptions,
} from "./types.ts";
export { isRectAnnotation, isSpacerItem } from "./types.ts";

export { buildFreeformPages } from "./build_freeform_pages.ts";
export type {
  FreeformPagesConfig,
  PageNumberFormat,
} from "./build_freeform_pages.ts";

export { getContentItemScene } from "./content_items.ts";

export {
  contentItemTarget,
  getContentItemId,
  getPageTextId,
  pageTextTarget,
} from "./page_targets.ts";
export { applyPageEdit, getTargetText } from "./page_edit.ts";
export type { PageEdit, TargetText } from "./page_edit.ts";
export { measureTargetTextGeometry } from "./target_text_geometry.ts";

export { optimizePageLayout } from "./optimize_page_layout.ts";
export type { OptimizePageLayoutResult } from "./optimize_page_layout.ts";

export { getFontsForPage } from "./extract_fonts.ts";
