// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AlignH,
  CustomMarkdownStyleOptions,
  FigureInputs,
  Measured,
  Scene,
  TextInfoUnkeyed,
} from "./deps.ts";

// =============================================================================
// Markdown-it Token Type
// =============================================================================

export type MarkdownItToken = {
  type: string;
  nesting: 1 | 0 | -1;
  content: string;
  markup: string;
  info: string;
  children: MarkdownItToken[] | null;
  attrs: [string, string][] | null;
  // markdown-it source-line range [startLine, endLine), 0-based. Present on
  // block tokens; used to map rendered blocks back to source lines.
  map: [number, number] | null;
};

// =============================================================================
// Image Map
// =============================================================================

export type ImageMap = Map<string, {
  dataUrl: string;
  width: number;
  height: number;
  altText?: string;
}>;

// =============================================================================
// Figure Map (for dynamic rendering)
// =============================================================================

export type FigureMap = Map<string, FigureInputs>;

// =============================================================================
// Renderer Input
// =============================================================================

export type MarkdownAutofitOptions = {
  minScale?: number;
  maxScale?: number;
  minFontSize?: number;
};

export type MarkdownRendererInput = {
  markdown: string;
  style?: CustomMarkdownStyleOptions;
  autofit?: boolean | MarkdownAutofitOptions;
};

// =============================================================================
// Parser Intermediate Representation
// =============================================================================

type InlineEmphasis = "bold" | "italic" | "bold-italic";

export type MarkdownInline =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "bold-italic"; text: string }
  // A link's own emphasis, from formatting INSIDE the link text
  // (`[**bold**](url)`), and `code` for a code span as its text
  // (`[`x`](url)`). Absent when the segment carries neither.
  | {
    type: "link";
    text: string;
    url: string;
    style?: InlineEmphasis;
    code?: boolean;
  }
  | { type: "break" }
  // A code span's emphasis, from emphasis around it (`**`x`**`).
  | { type: "code-inline"; text: string; style?: InlineEmphasis };

type MarkdownTextBlock =
  | { type: "paragraph"; content: MarkdownInline[] }
  | {
    type: "heading";
    level: 1 | 2 | 3 | 4 | 5 | 6;
    content: MarkdownInline[];
  }
  | { type: "horizontal-rule" }
  | { type: "code-block"; code: string };

type MarkdownListKind =
  | { listType: "bullet" }
  | { listType: "numbered"; start: number };

type MarkdownSourceLine = {
  // 0-based source line where this block starts (from markdown-it token.map).
  // Enables editor↔preview scroll sync and source mapping. Optional so callers
  // that don't need it are unaffected.
  line?: number;
};

export type ParsedMarkdownBlock =
  & (
    | MarkdownTextBlock
    | ({ type: "list"; items: ParsedMarkdownListItem[] } & MarkdownListKind)
    | { type: "blockquote"; blocks: ParsedMarkdownBlock[] }
    | {
      type: "image";
      src: string;
      alt: string;
      width?: number;
      height?: number;
    }
    | {
      type: "table";
      header?: MarkdownInline[][][];
      rows?: MarkdownInline[][][];
      // GFM column alignment (`:---`, `:---:`, `---:`), one entry per column;
      // undefined where the source gave none.
      align?: (AlignH | undefined)[];
    }
  )
  & MarkdownSourceLine;

export type ParsedMarkdownListItem = {
  // Empty for an empty item.
  blocks: ParsedMarkdownBlock[];
} & MarkdownSourceLine;

export type ParsedMarkdown = {
  blocks: ParsedMarkdownBlock[];
};

// =============================================================================
// Edits of markdown source
// =============================================================================

// Offsets in the source, the same two at a caret.
export type MarkdownSelection = { anchor: number; head: number };

export type MarkdownEdit = {
  // Against the source as it was, in source order.
  changes: { from: number; to: number; insert: string }[];
  // In the source as it becomes.
  selection: MarkdownSelection;
};

// What the next typed text takes in place of the style of the text it joins.
export type MarkdownTypingStyle = { bold?: boolean; italic?: boolean };

// The list, heading and quote that a line is in.
export type MarkdownLineMarks = {
  list?: "bullet" | "numbered";
  // 0 where it is no heading's.
  headingLevel: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  quote: boolean;
};

export type DrawableMarkdownBlock =
  & (
    | MarkdownTextBlock
    | ({ type: "list"; items: DrawableMarkdownListItem[] } & MarkdownListKind)
    | { type: "blockquote"; blocks: DrawableMarkdownBlock[] }
  )
  & MarkdownSourceLine;

export type DrawableMarkdownListItem = {
  blocks: DrawableMarkdownBlock[];
} & MarkdownSourceLine;

// =============================================================================
// FormattedText System
// =============================================================================

export type FormattedRunStyle = "normal" | "bold" | "italic" | "bold-italic";

export type FormattedRun = {
  text: string;
  style: FormattedRunStyle;
  link?: { url: string };
  isCode?: boolean;
};

// Inline `code` runs: their own text style (monospace by default) on a
// padded, rounded background — the same look as the HTML renderer.
export type InlineCodeStyle = {
  textInfo: TextInfoUnkeyed;
  backgroundColor: string;
};

export type FormattedText = {
  runs: FormattedRun[];
  baseStyle: TextInfoUnkeyed;
  codeStyle?: InlineCodeStyle;
};

// =============================================================================
// Measured Markdown (Renderer output)
// =============================================================================

// What does not fit a measured markdown's rect at the scale it is drawn at:
// its height, or its widest unbreakable run, which no line break narrows.
export type MarkdownOverflowCause = {
  axis: "height" | "width";
  need: number;
  available: number;
};

// Its bounds are the rect its content fills.
export type MeasuredMarkdown = Measured<MarkdownRendererInput> & {
  // Its blocks in the DU of its bounds, their corner at the origin, its frame
  // the size of the rect it was measured into.
  scene: Scene;
  autofitScale?: number;
  overflow: boolean;
  overflowCauses: MarkdownOverflowCause[];
};
