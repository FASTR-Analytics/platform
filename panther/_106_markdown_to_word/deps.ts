// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

export { assertNever, t3 } from "../_000_utils/mod.ts";
export { Color } from "../_001_color/mod.ts";
export type { TextInfoUnkeyed } from "../_001_font/mod.ts";
export {
  CustomMarkdownStyle,
  getListLevelStyle,
} from "../_004_markdown_style/mod.ts";
export type {
  CustomMarkdownStyleOptions,
  MergedMargin,
  MergedMarkdownStyle,
} from "../_004_markdown_style/mod.ts";
export type {
  FigureInputs,
  MeasuredFigure,
} from "../_011_figure_renderer/mod.ts";
export { getFigureAltText } from "../_012_figure_description/mod.ts";
export { parseMarkdown } from "../_105_markdown/mod.ts";
export type {
  FigureMap,
  ImageMap,
  MarkdownInline,
  ParsedMarkdown,
  ParsedMarkdownBlock,
} from "../_105_markdown/mod.ts";
export {
  AlignmentType,
  BorderStyle,
  convertInchesToTwip,
  Document,
  ExternalHyperlink,
  Footer,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
export type {
  AlignmentType as IAlignmentType,
  IImageOptions,
  ILevelsOptions,
  INumberingOptions,
  IParagraphOptions,
  ISectionPropertiesOptions,
  IStylesOptions,
  ITableCellOptions,
  PageOrientation as IPageOrientation,
  ShadingType as IShadingType,
} from "docx";
export { default as MarkdownIt } from "markdown-it";
