// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export type {
  FigureMap,
  FormattedRun,
  FormattedRunStyle,
  ImageMap,
  MarkdownAutofitOptions,
  MarkdownEdit,
  MarkdownInline,
  MarkdownLineMarks,
  MarkdownOverflowCause,
  MarkdownRendererInput,
  MarkdownSelection,
  MarkdownTypingStyle,
  MeasuredFormattedLine,
  MeasuredFormattedText,
  MeasuredMarkdown,
  MeasuredMarkdownBlock,
  MeasuredMarkdownBlockquote,
  MeasuredMarkdownCodeBlock,
  MeasuredMarkdownEmptyLine,
  MeasuredMarkdownHeading,
  MeasuredMarkdownHorizontalRule,
  MeasuredMarkdownList,
  MeasuredMarkdownListItem,
  MeasuredMarkdownParagraph,
  ParsedMarkdown,
  ParsedMarkdownBlock,
  ParsedMarkdownListItem,
} from "./types.ts";

export { MarkdownRenderer } from "./markdown_renderer.ts";
export { createMarkdownIt, parseMarkdown } from "./parser.ts";

export { mapMarkdownSource } from "./source_map.ts";
export type {
  MarkdownCharStyle,
  MarkdownMarker,
  MarkdownSourceMap,
  MarkdownTextChar,
  MarkdownTextUnit,
} from "./source_map.ts";

export {
  deleteMarkdownBackward,
  deleteMarkdownForward,
  deleteMarkdownSelection,
  insertMarkdownText,
  toggleMarkdownStyle,
} from "./text_edits.ts";
export {
  indentMarkdownList,
  insertMarkdownLineBreak,
  setMarkdownHeadingLevel,
  toggleMarkdownList,
  toggleMarkdownQuote,
} from "./block_edits.ts";
export {
  markdownLineMarks,
  markdownSelectedText,
  markdownSelectionHasStyle,
  markdownVisibleBounds,
  markdownWordAt,
} from "./edit_readers.ts";

export {
  findMarkdownTableOrImage,
  findUndrawableMarkdownBlock,
} from "./find_undrawable.ts";
export type { MarkdownTableOrImage } from "./find_undrawable.ts";

export {
  contentGroupToPageContentItem,
  groupMarkdownBlocksByContentType,
  markdownBlocksToSource,
  markdownBlockToPageContentItem,
} from "./convert_to_page_content.ts";
export type {
  ContentGroup,
  ConvertedPageContent,
} from "./convert_to_page_content.ts";

export { paginateMarkdown } from "./paginate_to_pages.ts";
export type { PageBreakRules, PaginationConfig } from "./paginate_to_pages.ts";

export { buildMarkdownPageContents } from "./build_markdown_pages.ts";
export type { MarkdownPagesConfig } from "./build_markdown_pages.ts";
